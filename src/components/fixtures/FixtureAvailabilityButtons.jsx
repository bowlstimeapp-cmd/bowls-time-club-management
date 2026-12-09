import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const POSITIONS = [
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '3', label: '3' },
  { value: 'skip', label: 'Skip' },
];

/**
 * Large Available / Unavailable controls for members.
 * Tapping the active option clears the choice.
 */
export default function FixtureAvailabilityButtons({
  status = null,
  preferredPosition = null,
  onChange,
  disabled = false,
  className,
}) {
  const [busy, setBusy] = useState(false);
  const current = status === 'available' || status === 'unavailable' ? status : null;

  const apply = async (nextStatus, nextPosition) => {
    if (disabled || busy) return;
    setBusy(true);
    try {
      await onChange(nextStatus, nextPosition);
    } finally {
      setBusy(false);
    }
  };

  const pickStatus = (value) => {
    if (current === value) apply(null, null);
    else apply(value, value === 'available' ? preferredPosition : null);
  };

  const pickPosition = (value) => {
    apply('available', preferredPosition === value ? null : value);
  };

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => pickStatus('available')}
          disabled={disabled || busy}
          className={cn(
            'inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 px-4 text-sm font-semibold transition-colors',
            current === 'available'
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
          )}
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Available'}
        </button>
        <button
          type="button"
          onClick={() => pickStatus('unavailable')}
          disabled={disabled || busy}
          className={cn(
            'inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 px-4 text-sm font-semibold transition-colors',
            current === 'unavailable'
              ? 'border-red-600 bg-red-600 text-white'
              : 'border-red-200 bg-white text-red-700 hover:bg-red-50'
          )}
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Unavailable'}
        </button>
      </div>

      {current === 'available' && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-gray-500">Preferred position</span>
          {POSITIONS.map((position) => (
            <button
              key={position.value}
              type="button"
              onClick={() => pickPosition(position.value)}
              disabled={disabled || busy}
              className={cn(
                'min-h-[36px] min-w-[40px] rounded-lg border px-2.5 text-sm font-medium transition-colors',
                preferredPosition === position.value
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              )}
            >
              {position.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}