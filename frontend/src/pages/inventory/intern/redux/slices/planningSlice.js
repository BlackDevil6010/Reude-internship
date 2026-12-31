import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../../../../api/axios.js';

const makeCode = (prefix) => {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${ymd}-${rand}`;
};

const extractList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.data)) return data.data;
  return [];
};

const normalizeDailySnapshots = (rawSnapshots = []) => {
  const byDate = new Map();
  rawSnapshots.forEach((s) => {
    const dateKey = s.snapshot_date || s.date;
    if (!dateKey) return;
    const existing = byDate.get(dateKey);
    const opening = Number(s.opening_stock ?? s.openingStock) || 0;
    const sIn = Number(s.stock_in ?? s.stockIn) || 0;
    const sOut = Number(s.stock_out ?? s.stockOut) || 0;
    const closing = Number(s.closing_stock ?? s.closingStock) || 0;

    if (!existing) {
      byDate.set(dateKey, {
        id: s.id || `SNAP-${dateKey}`,
        date: dateKey,
        openingStock: opening,
        totalOnHand: closing,
        totalReserved: Number(s.total_reserved ?? s.totalReserved) || 0,
        totalAvailable: Number(s.total_available ?? s.totalAvailable ?? closing) || 0,
        stockIn: sIn,
        stockOut: sOut,
        closingStock: closing,
        netChange: sIn - sOut,
        notes: s.notes || 'End-of-day stock verification snapshot',
        capturedBy: s.captured_by_email || s.capturedBy || 'Inventory Lead',
        capturedAt: s.created_at || s.capturedAt || new Date().toISOString()
      });
    } else {
      existing.openingStock += opening;
      existing.totalOnHand += closing;
      existing.totalAvailable += Number(s.total_available ?? s.totalAvailable ?? closing) || 0;
      existing.stockIn += sIn;
      existing.stockOut += sOut;
      existing.closingStock += closing;
      existing.netChange = existing.stockIn - existing.stockOut;
    }
  });

  return Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 120);
};

const normalizeSalesQueueOrder = (o) => {
  const items = Array.isArray(o.items) ? o.items : [];
  const first = items[0] || {};
  const totalQty = items.reduce((s, it) => s + (Number(it.quantity) || 0), 0);
  const rawStatus = String(o.fulfillment_status || o.status || 'CONFIRMED').toUpperCase();
  const status = rawStatus === 'CONFIRMED' ? 'PENDING' : rawStatus;

  return {
    id: o.id,
    orderNumber: o.order_number || o.orderNumber || String(o.id),
    customerRef: o.delivery_reference || o.order_number || 'Sales Order',
    salesRep: 'Sales Team',
    productId: first.product_id || first.product_sku || '',
    sku: String(first.product_sku || '').toUpperCase(),
    productName:
      items.length > 1
        ? `${first.product_name || first.product_sku || ''} (+${items.length - 1} more)`
        : (first.product_name || first.product_sku || ''),
    quantity: totalQty || Number(o.quantity) || 1,
    items,
    priority: o.priority || 'MEDIUM',
    dueDate: o.due_date || (o.created_at ? String(o.created_at).slice(0, 10) : ''),
    status,
    deliveryReference: o.delivery_reference || '',
    notes: o.notes || '',
    fromBackend: true,
    createdAt: o.created_at || new Date().toISOString(),
    updatedAt: o.created_at || new Date().toISOString()
  };
};

const normalizeProjectRequest = (r) => {
  const sku = String(r.product_sku || r.sku || '').toUpperCase();
  const reqNum = r.request_number || r.requestNumber || String(r.id);
  const codeFromReq = reqNum.includes('-') ? reqNum.split('-').slice(0, 2).join('-') : reqNum;
  return {
    id: r.id,
    requestNumber: reqNum,
    projectCode: String(r.project_code || codeFromReq || 'PRJ').toUpperCase(),
    projectName: r.project_name || r.projectName || 'Project Request',
    projectManager: r.project_manager || 'Project Team',
    productId: r.product_id || sku,
    sku,
    productName: r.product_name || r.productName || sku,
    quantity: Math.max(1, Number(r.quantity) || 1),
    priority: r.priority || 'MEDIUM',
    neededBy: r.needed_by || r.neededBy || '',
    status: String(r.status || 'PENDING').toUpperCase(),
    notes: r.notes || '',
    fromBackend: true,
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.created_at || new Date().toISOString()
  };
};

const normalizePurchaseRequest = (pr) => ({
  id: pr.id,
  requestNumber: pr.request_number || pr.requestNumber || String(pr.id),
  productId: pr.product || pr.productId || '',
  sku: String(pr.product_sku || pr.sku || '').toUpperCase(),
  productName: pr.product_name || pr.productName || pr.product_sku || '',
  quantity: Math.max(1, Number(pr.quantity) || 1),
  estimatedCost: Math.max(0, Number(pr.estimated_cost ?? pr.estimatedCost) || 0),
  source: pr.source || 'DEMAND_PLANNING',
  status: String(pr.status || 'PENDING_APPROVAL').toUpperCase(),
  justification: pr.justification || '',
  requestedBy: pr.requested_by_email || pr.requestedBy || 'Inventory Team',
  targetDepartment: 'FINANCE',
  fromBackend: true,
  createdAt: pr.created_at || new Date().toISOString(),
  updatedAt: pr.updated_at || pr.created_at || new Date().toISOString()
});

const normalizeSalesForecast = (f) => ({
  id: f.id,
  productId: f.product || f.productId || '',
  sku: String(f.product_sku || f.sku || '').toUpperCase(),
  productName: f.product_name || f.productName || f.product_sku || '',
  customerSegment: f.customer_segment || f.customerSegment || 'Enterprise Sales',
  expectedQty: Math.max(1, Number(f.expected_qty ?? f.expectedQty) || 1),
  expectedDate: f.expected_date || f.expectedDate || '',
  confidence: String(f.confidence || 'MEDIUM').toUpperCase(),
  submittedBy: f.submitted_by_email || f.submittedBy || 'Sales Team',
  notes: f.notes || '',
  status: String(f.status || 'ACTIVE').toUpperCase(),
  fromBackend: true,
  createdAt: f.created_at || new Date().toISOString(),
  updatedAt: f.updated_at || f.created_at || new Date().toISOString()
});

export const serializeTeamHubContent = ({
  channel = 'GENERAL',
  senderDept = 'INVENTORY',
  priority = 'MEDIUM',
  sku = '',
  linkedRef = '',
  subject = '',
  body = ''
}) => {
  const meta = [
    String(senderDept || 'INVENTORY').toUpperCase(),
    String(channel || 'GENERAL').toUpperCase(),
    String(priority || 'MEDIUM').toUpperCase(),
    String(sku || '').trim().toUpperCase(),
    String(linkedRef || '').trim()
  ].join('|');
  const cleanSubject = String(subject || '').trim();
  const cleanBody = String(body || '').trim();
  return `[${meta}]${cleanSubject ? ` ${cleanSubject}` : ''}\n${cleanBody}`.trim();
};

const normalizeTeamHubMessage = (m) => {
  const rawContent = String(m.content || '').trim();
  let senderDept = 'INVENTORY';
  let channel = 'GENERAL';
  let priority = 'MEDIUM';
  let sku = '';
  let linkedRef = '';
  let subject = '';
  let body = rawContent;

  const match = rawContent.match(/^\[([A-Z_]+)\|([A-Z_]+)\|([A-Z_]+)\|([^|\]]*)\|([^\]]*)\]\s*([^\n]*)(?:\n([\s\S]*))?$/);
  if (match) {
    senderDept = match[1] || 'INVENTORY';
    channel = match[2] || 'GENERAL';
    priority = match[3] || 'MEDIUM';
    sku = match[4] || '';
    linkedRef = match[5] || '';
    subject = (match[6] || '').trim();
    body = (match[7] || '').trim() || subject;
  } else {
    const firstLine = rawContent.split('\n')[0] || '';
    subject = firstLine.length > 60 ? `${firstLine.slice(0, 57)}...` : (firstLine || 'Team Hub Update');
  }

  return {
    id: String(m.id),
    channel,
    senderDept,
    senderName: m.sender_name || m.sender_email || 'Team Member',
    sku,
    linkedRef,
    priority,
    subject: subject || 'Team Hub Update',
    body,
    status: 'OPEN',
    replies: [],
    fromBackend: true,
    createdAt: m.created_at || new Date().toISOString(),
    updatedAt: m.created_at || new Date().toISOString()
  };
};

export const fetchSalesFulfillmentQueue = createAsyncThunk(
  'planning/fetchSalesFulfillmentQueue',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.get('/sales/fulfillment-queue/');
      return extractList(res.data).map(normalizeSalesQueueOrder);
    } catch (err) {
      return rejectWithValue({
        status: err?.status || 0,
        message: err?.message || 'Failed to load sales fulfillment queue.'
      });
    }
  }
);

export const fulfillSalesOrderOnServer = createAsyncThunk(
  'planning/fulfillSalesOrderOnServer',
  async (id, { rejectWithValue }) => {
    try {
      const res = await api.post(`/sales/fulfillment-queue/${id}/fulfill/`);
      return res.data;
    } catch (err) {
      return rejectWithValue({
        status: err?.status || 0,
        message: err?.message || 'Failed to fulfill sales order.'
      });
    }
  }
);

export const fetchProjectRequests = createAsyncThunk(
  'planning/fetchProjectRequests',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.get('/inventory/project-requests/');
      return extractList(res.data).map(normalizeProjectRequest);
    } catch (err) {
      return rejectWithValue({
        status: err?.status || 0,
        message: err?.message || 'Failed to load project material requests.'
      });
    }
  }
);

export const reserveProjectRequestOnServer = createAsyncThunk(
  'planning/reserveProjectRequestOnServer',
  async (id, { rejectWithValue }) => {
    try {
      const res = await api.post(`/inventory/project-requests/${id}/reserve/`);
      return { id, data: res.data };
    } catch (err) {
      return rejectWithValue({
        status: err?.status || 0,
        message: err?.message || 'Failed to reserve project materials.'
      });
    }
  }
);

export const issueProjectRequestOnServer = createAsyncThunk(
  'planning/issueProjectRequestOnServer',
  async (id, { rejectWithValue }) => {
    try {
      const res = await api.post(`/inventory/project-requests/${id}/issue/`);
      return { id, data: res.data };
    } catch (err) {
      return rejectWithValue({
        status: err?.status || 0,
        message: err?.message || 'Failed to issue project materials.'
      });
    }
  }
);

export const fetchTeamHubMessages = createAsyncThunk(
  'planning/fetchTeamHubMessages',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.get('/communications/messages/?channel=3-team-hub');
      return extractList(res.data).map(normalizeTeamHubMessage);
    } catch (err) {
      return rejectWithValue({
        status: err?.status || 0,
        message: err?.message || 'Failed to load team hub messages.'
      });
    }
  }
);

export const postTeamHubMessage = createAsyncThunk(
  'planning/postTeamHubMessage',
  async (payload, { rejectWithValue }) => {
    try {
      const content = serializeTeamHubContent(payload);
      const res = await api.post('/communications/messages/?channel=3-team-hub', {
        channel: '3-team-hub',
        content
      });
      return normalizeTeamHubMessage(res.data);
    } catch (err) {
      return rejectWithValue({
        status: err?.status || 0,
        message: err?.message || 'Failed to send team hub message.'
      });
    }
  }
);

export const fetchDailySnapshots = createAsyncThunk(
  'planning/fetchDailySnapshots',
  async (days = 30, { rejectWithValue }) => {
    try {
      const res = await api.get('/inventory/planning/daily-stock/', { params: { days } });
      return normalizeDailySnapshots(res.data?.snapshots || []);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to load daily stock snapshots.');
    }
  }
);

export const captureDailySnapshot = createAsyncThunk(
  'planning/captureDailySnapshot',
  async (payload = {}, { rejectWithValue }) => {
    try {
      const res = await api.post('/inventory/planning/daily-stock/snapshot/', {
        snapshot_date: payload.date || new Date().toISOString().slice(0, 10),
        notes: payload.notes || 'End-of-day stock verification snapshot',
        ...(payload.productId ? { product: payload.productId } : {})
      });
      return normalizeDailySnapshots(res.data?.snapshots || []);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to capture daily stock snapshot.');
    }
  }
);

export const fetchPurchaseRequests = createAsyncThunk(
  'planning/fetchPurchaseRequests',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.get('/procurement/purchase-requests/');
      return extractList(res.data).map(normalizePurchaseRequest);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to load purchase requests.');
    }
  }
);

export const addPurchaseRequest = createAsyncThunk(
  'planning/addPurchaseRequest',
  async (raw, { rejectWithValue }) => {
    try {
      const res = await api.post('/procurement/purchase-requests/', {
        product: raw.productId || raw.product,
        quantity: Math.max(1, Number(raw.quantity) || 1),
        estimated_cost: Math.max(0, Number(raw.estimatedCost) || 0),
        justification: String(raw.justification || '').trim()
      });
      return normalizePurchaseRequest(res.data);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to create purchase request.');
    }
  }
);

export const fetchSalesForecasts = createAsyncThunk(
  'planning/fetchSalesForecasts',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.get('/inventory/planning/forecasts/');
      return extractList(res.data).map(normalizeSalesForecast);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to load sales forecasts.');
    }
  }
);

export const addSalesForecast = createAsyncThunk(
  'planning/addSalesForecast',
  async (raw, { rejectWithValue }) => {
    try {
      const res = await api.post('/inventory/planning/forecasts/', {
        product: raw.productId || raw.product,
        customer_segment: String(raw.customerSegment || 'Enterprise Sales').trim(),
        expected_qty: Math.max(1, Number(raw.expectedQty) || 1),
        expected_date: raw.expectedDate || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        confidence: String(raw.confidence || 'MEDIUM').toUpperCase(),
        status: String(raw.status || 'ACTIVE').toUpperCase(),
        notes: String(raw.notes || '').trim()
      });
      return normalizeSalesForecast(res.data);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to create sales forecast.');
    }
  }
);

export const updateSalesForecastStatus = createAsyncThunk(
  'planning/updateSalesForecastStatus',
  async ({ id, status }, { rejectWithValue }) => {
    try {
      const res = await api.patch(`/inventory/planning/forecasts/${id}/`, {
        status: String(status || 'ACTIVE').toUpperCase()
      });
      return normalizeSalesForecast(res.data);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to update forecast status.');
    }
  }
);

export const deleteSalesForecast = createAsyncThunk(
  'planning/deleteSalesForecast',
  async (id, { rejectWithValue }) => {
    try {
      await api.delete(`/inventory/planning/forecasts/${id}/`);
      return id;
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to delete forecast.');
    }
  }
);

export const syncPlanningFromServer = createAsyncThunk(
  'planning/syncFromServer',
  async (_, { rejectWithValue }) => {
    try {
      const [dailyRes, salesRes, projRes, commRes, prRes, fcRes] = await Promise.allSettled([
        api.get('/inventory/planning/daily-stock/'),
        api.get('/sales/fulfillment-queue/'),
        api.get('/inventory/project-requests/'),
        api.get('/communications/messages/?channel=3-team-hub'),
        api.get('/procurement/purchase-requests/'),
        api.get('/inventory/planning/forecasts/')
      ]);

      const anySuccess = [dailyRes, salesRes, projRes, commRes, prRes, fcRes].some(
        (r) => r.status === 'fulfilled'
      );

      if (!anySuccess) {
        return rejectWithValue('Backend planning API unavailable.');
      }

      const dailyData =
        dailyRes.status === 'fulfilled'
          ? normalizeDailySnapshots(dailyRes.value.data?.snapshots || [])
          : null;

      const salesData =
        salesRes.status === 'fulfilled'
          ? extractList(salesRes.value.data).map(normalizeSalesQueueOrder)
          : null;

      const projData =
        projRes.status === 'fulfilled'
          ? extractList(projRes.value.data).map(normalizeProjectRequest)
          : null;

      const commData =
        commRes.status === 'fulfilled'
          ? extractList(commRes.value.data).map(normalizeTeamHubMessage)
          : null;

      const prData =
        prRes.status === 'fulfilled'
          ? extractList(prRes.value.data).map(normalizePurchaseRequest)
          : null;

      const fcData =
        fcRes.status === 'fulfilled'
          ? extractList(fcRes.value.data).map(normalizeSalesForecast)
          : null;

      return {
        dailySnapshots: dailyData || undefined,
        salesOrders: salesData || undefined,
        projectRequests: projData || undefined,
        teamMessages: commData || undefined,
        purchaseRequests: prData || undefined,
        salesForecasts: fcData || undefined,
        timestamp: new Date().toISOString()
      };
    } catch (err) {
      return rejectWithValue(err?.message || 'Planning sync failed.');
    }
  }
);

const initialState = {
  dailySnapshots: [],
  salesOrders: [],
  salesForecasts: [],
  projectRequests: [],
  purchaseRequests: [],
  teamMessages: [],
  lastSyncedAt: null,
  syncStatus: 'idle',
  syncError: null
};

export const planningSlice = createSlice({
  name: 'planning',
  initialState,
  reducers: {
    addSalesOrder: (state, action) => {
      const raw = action.payload;
      const now = new Date().toISOString();
      const order = {
        id: raw.id || makeCode('SO'),
        orderNumber: raw.orderNumber || makeCode('SO'),
        customerRef: String(raw.customerRef || 'Sales Customer').trim(),
        salesRep: String(raw.salesRep || 'Sales Team').trim(),
        productId: String(raw.productId || '').trim(),
        sku: String(raw.sku || raw.productId || '').trim().toUpperCase(),
        productName: String(raw.productName || '').trim(),
        quantity: Math.max(1, Number(raw.quantity) || 1),
        priority: raw.priority || 'MEDIUM',
        dueDate: raw.dueDate || new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
        status: raw.status || 'PENDING',
        notes: String(raw.notes || '').trim(),
        createdAt: now,
        updatedAt: now
      };
      state.salesOrders.unshift(order);
    },

    updateSalesOrderStatus: (state, action) => {
      const { id, status, notes } = action.payload;
      const order = state.salesOrders.find((o) => o.id === id);
      if (order) {
        order.status = status;
        if (notes !== undefined) order.notes = notes;
        order.updatedAt = new Date().toISOString();
        if (status === 'FULFILLED') order.fulfilledAt = order.updatedAt;
        if (status === 'RESERVED') order.reservedAt = order.updatedAt;
      }
    },

    deleteSalesOrder: (state, action) => {
      state.salesOrders = state.salesOrders.filter((o) => o.id !== action.payload);
    },

    addProjectRequest: (state, action) => {
      const raw = action.payload;
      const now = new Date().toISOString();
      const req = {
        id: raw.id || makeCode('PMR'),
        requestNumber: raw.requestNumber || makeCode('PMR'),
        projectCode: String(raw.projectCode || 'PRJ-GEN').trim().toUpperCase(),
        projectName: String(raw.projectName || 'General Engineering Project').trim(),
        projectManager: String(raw.projectManager || 'Project Team').trim(),
        productId: String(raw.productId || '').trim(),
        sku: String(raw.sku || raw.productId || '').trim().toUpperCase(),
        productName: String(raw.productName || '').trim(),
        quantity: Math.max(1, Number(raw.quantity) || 1),
        priority: raw.priority || 'MEDIUM',
        neededBy: raw.neededBy || new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
        status: raw.status || 'PENDING',
        notes: String(raw.notes || '').trim(),
        createdAt: now,
        updatedAt: now
      };
      state.projectRequests.unshift(req);
    },

    updateProjectRequestStatus: (state, action) => {
      const { id, status, notes } = action.payload;
      const req = state.projectRequests.find((r) => r.id === id);
      if (req) {
        req.status = status;
        if (notes !== undefined) req.notes = notes;
        req.updatedAt = new Date().toISOString();
        if (status === 'ISSUED') req.issuedAt = req.updatedAt;
        if (status === 'RESERVED') req.reservedAt = req.updatedAt;
      }
    },

    deleteProjectRequest: (state, action) => {
      state.projectRequests = state.projectRequests.filter((r) => r.id !== action.payload);
    },

    updatePurchaseRequestStatus: (state, action) => {
      const { id, status, grnNumber } = action.payload;
      const pr = state.purchaseRequests.find((p) => String(p.id) === String(id));
      if (pr) {
        pr.status = status;
        pr.updatedAt = new Date().toISOString();
        if (status === 'RECEIVED') {
          pr.receivedAt = pr.updatedAt;
          pr.grnNumber = grnNumber || makeCode('GRN');
        }
      }
    },

    deletePurchaseRequest: (state, action) => {
      state.purchaseRequests = state.purchaseRequests.filter((p) => String(p.id) !== String(action.payload));
    },

    addTeamMessage: (state, action) => {
      const raw = action.payload;
      const now = new Date().toISOString();
      const msg = {
        id: raw.id || makeCode('MSG'),
        channel: String(raw.channel || 'GENERAL').toUpperCase(),
        senderDept: String(raw.senderDept || 'INVENTORY').toUpperCase(),
        senderName: String(raw.senderName || 'Team Member').trim(),
        sku: raw.sku ? String(raw.sku).trim().toUpperCase() : '',
        linkedRef: raw.linkedRef ? String(raw.linkedRef).trim() : '',
        priority: String(raw.priority || 'MEDIUM').toUpperCase(),
        subject: String(raw.subject || '').trim(),
        body: String(raw.body || '').trim(),
        status: raw.status || 'OPEN',
        replies: [],
        createdAt: now,
        updatedAt: now
      };
      state.teamMessages.unshift(msg);
      state.teamMessages = state.teamMessages.slice(0, 300);
    },

    addMessageReply: (state, action) => {
      const { messageId, senderDept, senderName, body } = action.payload;
      const msg = state.teamMessages.find((m) => m.id === messageId);
      if (msg && body?.trim()) {
        const now = new Date().toISOString();
        msg.replies = Array.isArray(msg.replies) ? msg.replies : [];
        msg.replies.push({
          id: `RPL-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
          senderDept: String(senderDept || 'INVENTORY').toUpperCase(),
          senderName: String(senderName || 'Team Member').trim(),
          body: String(body).trim(),
          createdAt: now
        });
        msg.updatedAt = now;
      }
    },

    toggleMessageStatus: (state, action) => {
      const msg = state.teamMessages.find((m) => m.id === action.payload);
      if (msg) {
        msg.status = msg.status === 'OPEN' ? 'RESOLVED' : 'OPEN';
        msg.updatedAt = new Date().toISOString();
      }
    },

    deleteTeamMessage: (state, action) => {
      state.teamMessages = state.teamMessages.filter((m) => m.id !== action.payload);
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(syncPlanningFromServer.pending, (state) => {
        state.syncStatus = 'syncing';
        state.syncError = null;
      })
      .addCase(syncPlanningFromServer.fulfilled, (state, action) => {
        state.syncStatus = 'connected';
        state.syncError = null;
        if (Array.isArray(action.payload.dailySnapshots)) {
          state.dailySnapshots = action.payload.dailySnapshots;
        }
        if (Array.isArray(action.payload.salesOrders)) {
          state.salesOrders = action.payload.salesOrders;
        }
        if (Array.isArray(action.payload.projectRequests)) {
          state.projectRequests = action.payload.projectRequests;
        }
        if (Array.isArray(action.payload.teamMessages)) {
          state.teamMessages = action.payload.teamMessages;
        }
        if (Array.isArray(action.payload.purchaseRequests)) {
          state.purchaseRequests = action.payload.purchaseRequests;
        }
        if (Array.isArray(action.payload.salesForecasts)) {
          state.salesForecasts = action.payload.salesForecasts;
        }
        state.lastSyncedAt = action.payload.timestamp;
      })
      .addCase(syncPlanningFromServer.rejected, (state, action) => {
        state.syncStatus = 'offline';
        state.syncError = action.payload || 'Offline mode';
      })
      .addCase(fetchDailySnapshots.fulfilled, (state, action) => {
        state.dailySnapshots = action.payload;
      })
      .addCase(captureDailySnapshot.fulfilled, (state, action) => {
        const incoming = action.payload || [];
        incoming.forEach((snap) => {
          const idx = state.dailySnapshots.findIndex((s) => s.date === snap.date);
          if (idx >= 0) {
            state.dailySnapshots[idx] = snap;
          } else {
            state.dailySnapshots.unshift(snap);
          }
        });
        state.dailySnapshots.sort((a, b) => b.date.localeCompare(a.date));
        state.dailySnapshots = state.dailySnapshots.slice(0, 120);
      })
      .addCase(fetchPurchaseRequests.fulfilled, (state, action) => {
        state.purchaseRequests = action.payload;
      })
      .addCase(addPurchaseRequest.fulfilled, (state, action) => {
        state.purchaseRequests.unshift(action.payload);
      })
      .addCase(fetchSalesForecasts.fulfilled, (state, action) => {
        state.salesForecasts = action.payload;
      })
      .addCase(addSalesForecast.fulfilled, (state, action) => {
        state.salesForecasts.unshift(action.payload);
      })
      .addCase(updateSalesForecastStatus.fulfilled, (state, action) => {
        const idx = state.salesForecasts.findIndex((f) => String(f.id) === String(action.payload.id));
        if (idx >= 0) {
          state.salesForecasts[idx] = action.payload;
        }
      })
      .addCase(deleteSalesForecast.fulfilled, (state, action) => {
        state.salesForecasts = state.salesForecasts.filter((f) => String(f.id) !== String(action.payload));
      })
      .addCase(fetchSalesFulfillmentQueue.fulfilled, (state, action) => {
        state.syncStatus = 'connected';
        state.syncError = null;
        state.salesOrders = action.payload;
        state.lastSyncedAt = new Date().toISOString();
      })
      .addCase(fulfillSalesOrderOnServer.fulfilled, (state, action) => {
        const updatedId = action.payload?.id;
        const order = state.salesOrders.find((o) => String(o.id) === String(updatedId));
        if (order) {
          order.status = String(action.payload?.fulfillment_status || 'FULFILLED').toUpperCase();
          order.updatedAt = new Date().toISOString();
          order.fulfilledAt = order.updatedAt;
        }
      })
      .addCase(fetchProjectRequests.fulfilled, (state, action) => {
        state.syncStatus = 'connected';
        state.syncError = null;
        state.projectRequests = action.payload;
        state.lastSyncedAt = new Date().toISOString();
      })
      .addCase(reserveProjectRequestOnServer.fulfilled, (state, action) => {
        const { id, data } = action.payload;
        const req = state.projectRequests.find((r) => String(r.id) === String(id));
        if (req) {
          req.status = String(data?.status || 'RESERVED').toUpperCase();
          req.updatedAt = new Date().toISOString();
          req.reservedAt = req.updatedAt;
        }
      })
      .addCase(issueProjectRequestOnServer.fulfilled, (state, action) => {
        const { id, data } = action.payload;
        const req = state.projectRequests.find((r) => String(r.id) === String(id));
        if (req) {
          req.status = String(data?.status || 'ISSUED').toUpperCase();
          req.updatedAt = new Date().toISOString();
          req.issuedAt = req.updatedAt;
        }
      })
      .addCase(fetchTeamHubMessages.fulfilled, (state, action) => {
        state.syncStatus = 'connected';
        state.syncError = null;
        state.teamMessages = action.payload;
        state.lastSyncedAt = new Date().toISOString();
      })
      .addCase(postTeamHubMessage.fulfilled, (state, action) => {
        state.syncStatus = 'connected';
        state.syncError = null;
        const exists = state.teamMessages.some((m) => String(m.id) === String(action.payload.id));
        if (!exists) {
          state.teamMessages.unshift(action.payload);
          state.teamMessages = state.teamMessages.slice(0, 300);
        }
      });
  }
});

export const {
  addSalesOrder,
  updateSalesOrderStatus,
  deleteSalesOrder,
  addProjectRequest,
  updateProjectRequestStatus,
  deleteProjectRequest,
  updatePurchaseRequestStatus,
  deletePurchaseRequest,
  addTeamMessage,
  addMessageReply,
  toggleMessageStatus,
  deleteTeamMessage
} = planningSlice.actions;

export default planningSlice.reducer;
