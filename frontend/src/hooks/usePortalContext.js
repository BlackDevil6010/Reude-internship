import { useCallback, useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

/**
 * Fetches live /auth/me/ context from the backend for Phase 1 portal shells
 * and exposes connection status + refresh trigger.
 */
export function usePortalContext() {
  const { user, refreshUser } = useAuth();
  const [apiStatus, setApiStatus] = useState('checking'); // 'checking' | 'online' | 'degraded'
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState('');

  const syncContext = useCallback(async () => {
    setApiStatus('checking');
    setError('');
    try {
      await api.get('/auth/me/');
      await refreshUser();
      setApiStatus('online');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setApiStatus('degraded');
      setError(err?.message || 'Unable to sync with backend API.');
    }
  }, [refreshUser]);

  useEffect(() => {
    syncContext();
  }, [syncContext]);

  return {
    user,
    apiStatus,
    lastSyncedAt,
    error,
    syncContext,
  };
}
