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

// Live sync with REUDE Django API (falls back silently to localStorage)
export const syncPlanningFromServer = createAsyncThunk(
  'planning/syncFromServer',
  async (_, { rejectWithValue }) => {
    try {
      const [dashRes, salesRes, commRes, prRes] = await Promise.allSettled([
        api.get('/inventory/dashboard/'),
        api.get('/sales/fulfillment-queue/'),
        api.get('/communications/channels/'),
        api.get('/procurement/purchase-requests/')
      ]);

      const anySuccess = [dashRes, salesRes, commRes, prRes].some(
        (r) => r.status === 'fulfilled'
      );

      if (!anySuccess) {
        return rejectWithValue('Backend planning API unavailable. Using local workspace data.');
      }

      const salesData =
        salesRes.status === 'fulfilled'
          ? (Array.isArray(salesRes.value.data)
              ? salesRes.value.data
              : salesRes.value.data?.results || salesRes.value.data?.data || [])
          : null;

      const prData =
        prRes.status === 'fulfilled'
          ? (Array.isArray(prRes.value.data)
              ? prRes.value.data
              : prRes.value.data?.results || prRes.value.data?.data || [])
          : null;

      return {
        dailySnapshots: dashRes.status === 'fulfilled' ? (dashRes.value.data?.snapshots || undefined) : undefined,
        salesOrders: salesData || undefined,
        projectRequests: undefined,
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
        if (action.payload.dailySnapshots.length > 0) {
          state.dailySnapshots = action.payload.dailySnapshots;
        }
        if (action.payload.salesOrders.length > 0) {
          state.salesOrders = action.payload.salesOrders;
        }
        if (action.payload.projectRequests.length > 0) {
          state.projectRequests = action.payload.projectRequests;
        }
        if (action.payload.purchaseRequests.length > 0) {
          state.purchaseRequests = action.payload.purchaseRequests;
        }
        state.lastSyncedAt = action.payload.timestamp;
        persistPlanningState(state);
      })
      .addCase(syncPlanningFromServer.rejected, (state, action) => {
        state.syncStatus = 'offline';
        state.syncError = action.payload || 'Offline mode';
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
