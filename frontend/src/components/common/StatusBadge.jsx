const VARIANT_STYLES = {
  success: 'bg-green-50 text-reude-success border-green-200',
  info: 'bg-blue-50 text-reude-info border-blue-200',
  warning: 'bg-amber-50 text-reude-warning border-amber-200',
  error: 'bg-red-50 text-reude-error border-red-200',
  brand: 'bg-reude-orange-light text-reude-orange-dark border-orange-200',
  neutral: 'bg-gray-100 text-gray-700 border-gray-200',
};

const DOT_STYLES = {
  success: 'bg-reude-success',
  info: 'bg-reude-info',
  warning: 'bg-reude-warning',
  error: 'bg-reude-error',
  brand: 'bg-reude-orange',
  neutral: 'bg-gray-500',
};

export default function StatusBadge({
  label,
  variant = 'neutral',
  showDot = true,
  className = '',
}) {
  const style = VARIANT_STYLES[variant] || VARIANT_STYLES.neutral;
  const dotStyle = DOT_STYLES[variant] || DOT_STYLES.neutral;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${style} ${className}`}
    >
      {showDot ? <span className={`h-1.5 w-1.5 rounded-full ${dotStyle}`} /> : null}
      {label}
    </span>
  );
}
