import { AlertCircle, X } from 'lucide-react';

export default function ErrorAlert({
  title = 'Error',
  message,
  onDismiss,
  className = '',
}) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-reude-error ${className}`}
    >
      <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        <p className="text-red-700 break-words">{message}</p>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="text-red-500 hover:text-red-700 p-0.5 rounded"
          aria-label="Dismiss error"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
