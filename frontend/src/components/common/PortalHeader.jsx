import { RefreshCw } from 'lucide-react';
import { ErrorAlert, StatusBadge } from './index';

export default function PortalHeader({
  title,
  subtitle,
  badgeLabel,
  apiStatus,
  lastSyncedAt,
  error,
  onRefresh,
}) {
  const statusBadge =
    apiStatus === 'online'
      ? { label: 'API Connected', variant: 'success' }
      : apiStatus === 'checking'
        ? { label: 'Syncing API...', variant: 'info' }
        : { label: 'API Offline / Degraded', variant: 'warning' };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-sm p-5 sm:p-6 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-reude-orange via-reude-orange-dark to-reude-orange/40" />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight text-reude-charcoal">
                {title}
              </h1>
              {badgeLabel ? <StatusBadge label={badgeLabel} variant="brand" /> : null}
            </div>
            <p className="mt-1 text-sm text-gray-500">{subtitle}</p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            <StatusBadge label={statusBadge.label} variant={statusBadge.variant} />
            {lastSyncedAt ? (
              <span className="text-xs text-gray-400 hidden md:inline">
                Synced {lastSyncedAt}
              </span>
            ) : null}
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-reude-orange-light/50 hover:border-reude-orange/40 text-xs font-semibold text-reude-charcoal transition-all"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync
            </button>
          </div>
        </div>
      </div>

      {error ? <ErrorAlert title="Backend Sync Notice" message={error} /> : null}
    </div>
  );
}
