import { Loader2 } from 'lucide-react';

const SIZE_CLASSES = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-10 w-10',
};

export default function LoadingSpinner({ size = 'md', label = '', className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-2 ${className}`}>
      <Loader2
        className={`animate-spin text-reude-orange ${SIZE_CLASSES[size] || SIZE_CLASSES.md}`}
        aria-hidden="true"
      />
      {label ? (
        <span className="text-sm font-medium text-gray-600">{label}</span>
      ) : null}
    </div>
  );
}
