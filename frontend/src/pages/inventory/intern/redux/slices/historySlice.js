import { createSlice } from '@reduxjs/toolkit';

const STORAGE_KEY = 'reude_erp_history';

const loadStoredHistory = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('Error loading history:', e);
    return [];
  }
};

const persistHistory = (logs) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
  } catch (e) {
    console.error('Error saving history:', e);
  }
};

const initialState = {
  logs: loadStoredHistory()
};

const formatCurrentDateTime = () => {
  const d = new Date();
  const dateStr = d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return { date: dateStr, time: timeStr, iso: d.toISOString() };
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
      // Keep up to 1000 audit entries
      if (state.logs.length > 1000) {
        state.logs = state.logs.slice(0, 1000);
      }
      persistHistory(state.logs);
    },
    logActivity: (state, action) => {
      // Alias for addLog
      historySlice.caseReducers.addLog(state, action);
    },
    clearHistory: (state) => {
      state.logs = [];
      persistHistory([]);
    }
  }
});

export const { addLog, logActivity, clearHistory } = historySlice.actions;
export default historySlice.reducer;
