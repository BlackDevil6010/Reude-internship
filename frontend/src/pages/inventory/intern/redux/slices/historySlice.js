import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../../../../api/axios.js';

const formatCurrentDateTime = (iso) => {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) {
    return { date: String(iso || '').slice(0, 10), time: '', iso: String(iso || '') };
  }
  const dateStr = d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return { date: dateStr, time: timeStr, iso: d.toISOString() };
};

export const normalizeHistoryEntry = (item) => {
  const dt = formatCurrentDateTime(item?.created_at || item?.timestamp);
  return {
    id: item?.id || `ACT-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    source: item?.source || 'audit_log',
    date: item?.date || dt.date,
    time: item?.time || dt.time,
    timestamp: item?.created_at || item?.timestamp || dt.iso,
    type: item?.type || item?.actionType || 'INFO',
    action: item?.action || item?.title || 'System Activity',
    title: item?.title || item?.action || 'System Activity',
    description: item?.description || '',
    entityType: item?.entity_type || item?.entityType || 'General',
    entityId: item?.entity_id || item?.entityId || '',
    badgeColor: item?.badge_color || item?.badgeColor || 'blue',
    user: item?.actor_email || item?.user || item?.actor || 'System',
    actor: item?.actor_email || item?.actor || item?.user || 'System'
  };
};

export const fetchHistory = createAsyncThunk(
  'history/fetchHistory',
  async (params = {}, { rejectWithValue }) => {
    try {
      const cleanParams = {};
      if (params.type && params.type !== 'ALL') cleanParams.type = params.type;
      if (params.search) cleanParams.search = params.search;
      if (params.limit) cleanParams.limit = params.limit;
      const res = await api.get('/inventory/history/', { params: cleanParams });
      const list = Array.isArray(res.data?.results)
        ? res.data.results
        : Array.isArray(res.data)
        ? res.data
        : [];
      return list.map(normalizeHistoryEntry);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to load audit history.');
    }
  }
);

const initialState = {
  logs: [],
  loading: false,
  error: null
};

export const historySlice = createSlice({
  name: 'history',
  initialState,
  reducers: {
    addLog: (state, action) => {
      const dt = formatCurrentDateTime();
      const payload = action.payload || {};
      const newLog = {
        id: `ACT-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        source: 'client',
        date: payload.date || dt.date,
        time: payload.time || dt.time,
        timestamp: payload.timestamp || dt.iso,
        type: payload.type || payload.actionType || 'INFO',
        action: payload.action || payload.title || 'System Activity',
        title: payload.title || payload.action || 'System Activity',
        description: payload.description || '',
        entityType: payload.entityType || 'General',
        entityId: payload.entityId || '',
        badgeColor: payload.badgeColor || 'blue',
        user: payload.user || payload.actor || 'Administrator',
        actor: payload.actor || payload.user || 'Administrator'
      };
      state.logs.unshift(newLog);
      if (state.logs.length > 1000) {
        state.logs = state.logs.slice(0, 1000);
      }
    },
    logActivity: (state, action) => {
      historySlice.caseReducers.addLog(state, action);
    },
    clearHistory: (state) => {
      state.logs = [];
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchHistory.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchHistory.fulfilled, (state, action) => {
        state.loading = false;
        state.logs = action.payload;
      })
      .addCase(fetchHistory.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to load audit history.';
      });
  }
});

export const { addLog, logActivity, clearHistory } = historySlice.actions;
export default historySlice.reducer;
