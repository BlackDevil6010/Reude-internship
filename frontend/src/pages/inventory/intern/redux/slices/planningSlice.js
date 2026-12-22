import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../../../../api/axios.js';

const PLANNING_KEY = 'reude_erp_planning';

const loadPlanningState = () => {
  try {
    const raw = localStorage.getItem(PLANNING_KEY);
    if (!raw) {
      return {
        dailySnapshots: [],
        salesOrders: [],
        salesForecasts: [],
        projectRequests: [],
        purchaseRequests: [],
        teamMessages: [],
        lastSyncedAt: null
      };
    }
    const parsed = JSON.parse(raw);
    return {
      dailySnapshots: Array.isArray(parsed.dailySnapshots) ? parsed.dailySnapshots : [],
      salesOrders: Array.isArray(parsed.salesOrders) ? parsed.salesOrders : [],
      salesForecasts: Array.isArray(parsed.salesForecasts) ? parsed.salesForecasts : [],
      projectRequests: Array.isArray(parsed.projectRequests) ? parsed.projectRequests : [],
      purchaseRequests: Array.isArray(parsed.purchaseRequests) ? parsed.purchaseRequests : [],
      teamMessages: Array.isArray(parsed.teamMessages) ? parsed.teamMessages : [],
      lastSyncedAt: parsed.lastSyncedAt || null
    };
  } catch (err) {
    console.error('Error loading planning state:', err);
    return {
      dailySnapshots: [],
      salesOrders: [],
      salesForecasts: [],
      projectRequests: [],
      purchaseRequests: [],
      teamMessages: [],
      lastSyncedAt: null
    };
  }
};

const persistPlanningState = (state) => {
  try {
    localStorage.setItem(
      PLANNING_KEY,
      JSON.stringify({
        dailySnapshots: state.dailySnapshots,
        salesOrders: state.salesOrders,
        salesForecasts: state.salesForecasts,
        projectRequests: state.projectRequests,
        purchaseRequests: state.purchaseRequests,
        teamMessages: state.teamMessages,
        lastSyncedAt: state.lastSyncedAt
      })
    );
  } catch (err) {
    console.error('Error persisting planning state:', err);
  }
};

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
        status: err?.response?.status || 0,
        message: err?.response?.data?.detail || err?.message || 'Failed to load sales fulfillment queue.'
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
        status: err?.response?.status || 0,
        message: err?.response?.data?.detail || err?.message || 'Failed to fulfill sales order.'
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
        status: err?.response?.status || 0,
        message: err?.response?.data?.detail || err?.message || 'Failed to load project material requests.'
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
        status: err?.response?.status || 0,
        message: err?.response?.data?.detail || err?.message || 'Failed to reserve project materials.'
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
        status: err?.response?.status || 0,
        message: err?.response?.data?.detail || err?.message || 'Failed to issue project materials.'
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
        status: err?.response?.status || 0,
        message: err?.response?.data?.detail || err?.message || 'Failed to load team hub messages.'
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
        status: err?.response?.status || 0,
        message: err?.response?.data?.detail || err?.message || 'Failed to send team hub message.'
      });
    }
  }
);

// Live sync with REUDE Django API (falls back silently to localStorage)
export const syncPlanningFromServer = createAsyncThunk(
  'planning/syncFromServer',
  async (_, { rejectWithValue }) => {
    try {
      const [dashRes, salesRes, projRes, commRes, prRes] = await Promise.allSettled([
        api.get('/inventory/dashboard/'),
        api.get('/sales/fulfillment-queue/'),
        api.get('/inventory/project-requests/'),
        api.get('/communications/messages/?channel=3-team-hub'),
        api.get('/procurement/purchase-requests/')
      ]);

      const anySuccess = [dashRes, salesRes, projRes, commRes, prRes].some(
        (r) => r.status === 'fulfilled'
      );

      if (!anySuccess) {
        return rejectWithValue('Backend planning API unavailable. Using local workspace data.');
      }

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
          ? extractList(prRes.value.data)
          : null;

      return {
        dailySnapshots: dashRes.status === 'fulfilled' ? (dashRes.value.data?.snapshots || undefined) : undefined,
        salesOrders: salesData || undefined,
        projectRequests: projData || undefined,
        teamMessages: commData || undefined,
        purchaseRequests: prData || undefined,
        timestamp: new Date().toISOString()
      };
    } catch (err) {
      return rejectWithValue(err?.message || 'Offline mode active');
    }
  }
);

const loaded = loadPlanningState();

const initialState = {
  ...loaded,
  syncStatus: 'idle', // 'idle' | 'syncing' | 'connected' | 'offline'
  syncError: null
};

export const planningSlice = createSlice({
  name: 'planning',
  initialState,
  reducers: {
    // --- Daily Stock Snapshot ---
    captureDailySnapshot: (state, action) => {
      const { date, totalOnHand, totalReserved, totalAvailable, stockIn, stockOut, notes, capturedBy } = action.payload;
      const snapDate = date || new Date().toISOString().slice(0, 10);
      const now = new Date().toISOString();

      const existingIdx = state.dailySnapshots.findIndex(s => s.date === snapDate);
      const record = {
        id: existingIdx >= 0 ? state.dailySnapshots[existingIdx].id : `SNAP-${snapDate}`,
        date: snapDate,
        totalOnHand: Number(totalOnHand) || 0,
        totalReserved: Number(totalReserved) || 0,
        totalAvailable: Number(totalAvailable) || 0,
        stockIn: Number(stockIn) || 0,
        stockOut: Number(stockOut) || 0,
        netChange: (Number(stockIn) || 0) - (Number(stockOut) || 0),
        notes: notes || 'End-of-day stock verification snapshot',
        capturedBy: capturedBy || 'Inventory Lead',
        capturedAt: now
      };

      if (existingIdx >= 0) {
        state.dailySnapshots[existingIdx] = record;
      } else {
        state.dailySnapshots.unshift(record);
      }

      state.dailySnapshots.sort((a, b) => b.date.localeCompare(a.date));
      state.dailySnapshots = state.dailySnapshots.slice(0, 120);
      persistPlanningState(state);
    },

    // --- Sales Team Fulfillment Orders ---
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
        status: raw.status || 'PENDING', // PENDING | RESERVED | FULFILLED | CANCELLED
        notes: String(raw.notes || '').trim(),
        createdAt: now,
        updatedAt: now
      };
      state.salesOrders.unshift(order);
      persistPlanningState(state);
    },

    updateSalesOrderStatus: (state, action) => {
      const { id, status, notes } = action.payload;
      const order = state.salesOrders.find(o => o.id === id);
      if (order) {
        order.status = status;
        if (notes !== undefined) order.notes = notes;
        order.updatedAt = new Date().toISOString();
        if (status === 'FULFILLED') order.fulfilledAt = order.updatedAt;
        if (status === 'RESERVED') order.reservedAt = order.updatedAt;
        persistPlanningState(state);
      }
    },

    deleteSalesOrder: (state, action) => {
      state.salesOrders = state.salesOrders.filter(o => o.id !== action.payload);
      persistPlanningState(state);
    },

    // --- Project Team Material Requests ---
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
        status: raw.status || 'PENDING', // PENDING | RESERVED | ISSUED | CANCELLED
        notes: String(raw.notes || '').trim(),
        createdAt: now,
        updatedAt: now
      };
      state.projectRequests.unshift(req);
      persistPlanningState(state);
    },

    updateProjectRequestStatus: (state, action) => {
      const { id, status, notes } = action.payload;
      const req = state.projectRequests.find(r => r.id === id);
      if (req) {
        req.status = status;
        if (notes !== undefined) req.notes = notes;
        req.updatedAt = new Date().toISOString();
        if (status === 'ISSUED') req.issuedAt = req.updatedAt;
        if (status === 'RESERVED') req.reservedAt = req.updatedAt;
        persistPlanningState(state);
      }
    },

    deleteProjectRequest: (state, action) => {
      state.projectRequests = state.projectRequests.filter(r => r.id !== action.payload);
      persistPlanningState(state);
    },

    // --- Purchase Requests (Demand -> Procurement -> Finance Approval) ---
    addPurchaseRequest: (state, action) => {
      const raw = action.payload;
      const now = new Date().toISOString();
      const pr = {
        id: raw.id || makeCode('PR'),
        requestNumber: raw.requestNumber || makeCode('PR'),
        productId: String(raw.productId || '').trim(),
        sku: String(raw.sku || raw.productId || '').trim().toUpperCase(),
        productName: String(raw.productName || '').trim(),
        quantity: Math.max(1, Number(raw.quantity) || 1),
        estimatedCost: Math.max(0, Number(raw.estimatedCost) || 0),
        source: raw.source || 'DEMAND_PLANNING', // DEMAND_PLANNING | LOW_STOCK | MANUAL
        status: raw.status || 'PENDING_APPROVAL', // PENDING_APPROVAL | APPROVED | ORDERED | REJECTED
        justification: String(raw.justification || '').trim(),
        requestedBy: raw.requestedBy || 'Inventory Team',
        targetDepartment: 'FINANCE',
        createdAt: now,
        updatedAt: now
      };
      state.purchaseRequests.unshift(pr);
      persistPlanningState(state);
    },

    updatePurchaseRequestStatus: (state, action) => {
      const { id, status, grnNumber } = action.payload;
      const pr = state.purchaseRequests.find(p => p.id === id);
      if (pr) {
        pr.status = status;
        pr.updatedAt = new Date().toISOString();
        if (status === 'RECEIVED') {
          pr.receivedAt = pr.updatedAt;
          pr.grnNumber = grnNumber || makeCode('GRN');
        }
        persistPlanningState(state);
      }
    },

    deletePurchaseRequest: (state, action) => {
      state.purchaseRequests = state.purchaseRequests.filter(p => p.id !== action.payload);
      persistPlanningState(state);
    },

    // --- Sales Demand Forecasts (early S&OP demand signals) ---
    addSalesForecast: (state, action) => {
      const raw = action.payload;
      const now = new Date().toISOString();
      const forecast = {
        id: raw.id || makeCode('FC'),
        productId: String(raw.productId || '').trim(),
        sku: String(raw.sku || raw.productId || '').trim().toUpperCase(),
        productName: String(raw.productName || '').trim(),
        customerSegment: String(raw.customerSegment || 'Enterprise Sales').trim(),
        expectedQty: Math.max(1, Number(raw.expectedQty) || 1),
        expectedDate: raw.expectedDate || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        confidence: raw.confidence || 'MEDIUM', // HIGH | MEDIUM | LOW
        submittedBy: String(raw.submittedBy || 'Sales Team').trim(),
        notes: String(raw.notes || '').trim(),
        status: raw.status || 'ACTIVE', // ACTIVE | CONVERTED | ARCHIVED
        createdAt: now
      };
      state.salesForecasts.unshift(forecast);
      persistPlanningState(state);
    },

    updateSalesForecastStatus: (state, action) => {
      const { id, status } = action.payload;
      const fc = state.salesForecasts.find(f => f.id === id);
      if (fc) {
        fc.status = status;
        fc.updatedAt = new Date().toISOString();
        persistPlanningState(state);
      }
    },

    deleteSalesForecast: (state, action) => {
      state.salesForecasts = state.salesForecasts.filter(f => f.id !== action.payload);
      persistPlanningState(state);
    },

    // --- 3-Team Communication Hub (Inventory <-> Sales <-> Projects) ---
    addTeamMessage: (state, action) => {
      const raw = action.payload;
      const now = new Date().toISOString();
      const msg = {
        id: raw.id || makeCode('MSG'),
        channel: String(raw.channel || 'GENERAL').toUpperCase(), // SALES | PROJECTS | PROCUREMENT | GENERAL
        senderDept: String(raw.senderDept || 'INVENTORY').toUpperCase(), // INVENTORY | SALES | PROJECTS
        senderName: String(raw.senderName || 'Team Member').trim(),
        sku: raw.sku ? String(raw.sku).trim().toUpperCase() : '',
        linkedRef: raw.linkedRef ? String(raw.linkedRef).trim() : '',
        priority: String(raw.priority || 'MEDIUM').toUpperCase(), // LOW | MEDIUM | HIGH | CRITICAL
        subject: String(raw.subject || '').trim(),
        body: String(raw.body || '').trim(),
        status: raw.status || 'OPEN', // OPEN | RESOLVED
        replies: [],
        createdAt: now,
        updatedAt: now
      };
      state.teamMessages.unshift(msg);
      state.teamMessages = state.teamMessages.slice(0, 300);
      persistPlanningState(state);
    },

    addMessageReply: (state, action) => {
      const { messageId, senderDept, senderName, body } = action.payload;
      const msg = state.teamMessages.find(m => m.id === messageId);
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
        persistPlanningState(state);
      }
    },

    toggleMessageStatus: (state, action) => {
      const msg = state.teamMessages.find(m => m.id === action.payload);
      if (msg) {
        msg.status = msg.status === 'OPEN' ? 'RESOLVED' : 'OPEN';
        msg.updatedAt = new Date().toISOString();
        persistPlanningState(state);
      }
    },

    deleteTeamMessage: (state, action) => {
      state.teamMessages = state.teamMessages.filter(m => m.id !== action.payload);
      persistPlanningState(state);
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
        if (Array.isArray(action.payload.dailySnapshots) && action.payload.dailySnapshots.length > 0) {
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
        if (Array.isArray(action.payload.purchaseRequests) && action.payload.purchaseRequests.length > 0) {
          state.purchaseRequests = action.payload.purchaseRequests;
        }
        state.lastSyncedAt = action.payload.timestamp;
        persistPlanningState(state);
      })
      .addCase(syncPlanningFromServer.rejected, (state, action) => {
        state.syncStatus = 'offline';
        state.syncError = action.payload || 'Offline mode';
      })
      .addCase(fetchSalesFulfillmentQueue.fulfilled, (state, action) => {
        state.syncStatus = 'connected';
        state.syncError = null;
        state.salesOrders = action.payload;
        state.lastSyncedAt = new Date().toISOString();
        persistPlanningState(state);
      })
      .addCase(fulfillSalesOrderOnServer.fulfilled, (state, action) => {
        const updatedId = action.payload?.id;
        const order = state.salesOrders.find(o => String(o.id) === String(updatedId));
        if (order) {
          order.status = String(action.payload?.fulfillment_status || 'FULFILLED').toUpperCase();
          order.updatedAt = new Date().toISOString();
          order.fulfilledAt = order.updatedAt;
          persistPlanningState(state);
        }
      })
      .addCase(fetchProjectRequests.fulfilled, (state, action) => {
        state.syncStatus = 'connected';
        state.syncError = null;
        state.projectRequests = action.payload;
        state.lastSyncedAt = new Date().toISOString();
        persistPlanningState(state);
      })
      .addCase(reserveProjectRequestOnServer.fulfilled, (state, action) => {
        const { id, data } = action.payload;
        const req = state.projectRequests.find(r => String(r.id) === String(id));
        if (req) {
          req.status = String(data?.status || 'RESERVED').toUpperCase();
          req.updatedAt = new Date().toISOString();
          req.reservedAt = req.updatedAt;
          persistPlanningState(state);
        }
      })
      .addCase(issueProjectRequestOnServer.fulfilled, (state, action) => {
        const { id, data } = action.payload;
        const req = state.projectRequests.find(r => String(r.id) === String(id));
        if (req) {
          req.status = String(data?.status || 'ISSUED').toUpperCase();
          req.updatedAt = new Date().toISOString();
          req.issuedAt = req.updatedAt;
          persistPlanningState(state);
        }
      })
      .addCase(fetchTeamHubMessages.fulfilled, (state, action) => {
        state.syncStatus = 'connected';
        state.syncError = null;
        state.teamMessages = action.payload;
        state.lastSyncedAt = new Date().toISOString();
        persistPlanningState(state);
      })
      .addCase(postTeamHubMessage.fulfilled, (state, action) => {
        state.syncStatus = 'connected';
        state.syncError = null;
        const exists = state.teamMessages.some(m => String(m.id) === String(action.payload.id));
        if (!exists) {
          state.teamMessages.unshift(action.payload);
          state.teamMessages = state.teamMessages.slice(0, 300);
          persistPlanningState(state);
        }
      });
  }
});

export const {
  captureDailySnapshot,
  addSalesOrder,
  updateSalesOrderStatus,
  deleteSalesOrder,
  addProjectRequest,
  updateProjectRequestStatus,
  deleteProjectRequest,
  addPurchaseRequest,
  updatePurchaseRequestStatus,
  deletePurchaseRequest,
  addSalesForecast,
  updateSalesForecastStatus,
  deleteSalesForecast,
  addTeamMessage,
  addMessageReply,
  toggleMessageStatus,
  deleteTeamMessage
} = planningSlice.actions;

export default planningSlice.reducer;
