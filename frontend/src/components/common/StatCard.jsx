import { TrendingDown, TrendingUp } from 'lucide-react';

export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendDirection = 'up',
  accentColor = 'orange',
}) {
  const accentBg = {
    orange: 'bg-reude-orange-light text-reude-orange',
    success: 'bg-green-50 text-reude-success',
    info: 'bg-blue-50 text-reude-info',
    warning: 'bg-amber-50 text-reude-warning',
    error: 'bg-red-50 text-reude-error',
  }[accentColor] || 'bg-reude-orange-light text-reude-orange';

  return (
    <div className="group bg-white rounded-2xl border border-gray-200/90 p-5 shadow-sm hover:shadow-md hover:border-reude-orange/40 transition-all duration-200">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
            {title}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-reude-charcoal tabular-nums truncate">
            {value}
          </p>
        </div>
        {Icon ? (
          <div className={`p-2.5 rounded-xl shrink-0 ring-1 ring-inset ring-black/5 group-hover:scale-105 transition-transform ${accentBg}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        ) : null}
      </div>

      {(subtitle || trend) ? (
        <div className="mt-3 flex items-center gap-2 text-xs">
          {trend ? (
            <span
              className={`inline-flex items-center gap-1 font-semibold ${
                trendDirection === 'down' ? 'text-reude-error' : 'text-reude-success'
              }`}
            >
              {trendDirection === 'down' ? (
                <TrendingDown className="h-3.5 w-3.5" />
              ) : (
                <TrendingUp className="h-3.5 w-3.5" />
              )}
              {trend}
            </span>
          ) : null}
          {subtitle ? <span className="text-gray-500 truncate">{subtitle}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
