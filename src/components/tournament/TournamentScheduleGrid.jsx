import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CalendarClock, Maximize2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatTime12h, matchVersusLabel } from '@/lib/tournamentSchedule';

/**
 * The match day schedule laid out like the rink booking grid: times down the
 * side, one column per rink. Tap it to open the same grid full screen.
 */
export default function TournamentScheduleGrid({
  sessions = [],
  rinkCount = 4,
  getMemberName,
  title,
  dateLabel,
}) {
  const [full, setFull] = useState(false);
  const played = sessions.filter((session) => session.games.length > 0);
  const highestRink = played.reduce(
    (max, session) => session.games.reduce((m, game) => Math.max(m, game.rink), max),
    0,
  );
  const rinkNumbers = Array.from({ length: Math.max(rinkCount || 0, highestRink, 1) }, (_, i) => i + 1);

  useEffect(() => {
    if (!full) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [full]);

  if (played.length === 0) return null;

  const grid = (big) => (
    <div className="overflow-x-auto">
      <div style={{ minWidth: big ? '720px' : '520px' }}>
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `62px repeat(${rinkNumbers.length}, minmax(88px, 1fr))` }}
        >
          <div className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400">Time</div>
          {rinkNumbers.map((rink) => (
            <div
              key={`head-${rink}`}
              className={cn('pb-1 text-center font-semibold text-gray-600', big ? 'text-sm' : 'text-[11px]')}
            >
              Rink {rink}
            </div>
          ))}
          {played.map((session) => (
            <React.Fragment key={session.index}>
              <div className={cn('flex items-center px-1 font-medium text-gray-600', big ? 'text-sm' : 'text-[11px]')}>
                {formatTime12h(session.time)}
              </div>
              {rinkNumbers.map((rink) => {
                const game = session.games.find((g) => g.rink === rink);
                return (
                  <div
                    key={`${session.index}-${rink}`}
                    className={cn(
                      'rounded-md border p-1.5',
                      big ? 'min-h-[68px]' : 'min-h-[52px]',
                      game
                        ? 'border-emerald-300 bg-emerald-50'
                        : 'border-dashed border-gray-200 bg-gray-50/60',
                    )}
                  >
                    {game ? (
                      <>
                        <div className={cn('font-semibold leading-tight text-emerald-800', big ? 'text-xs' : 'text-[10px]')}>
                          {game.roundName}
                        </div>
                        <div className={cn('leading-tight text-gray-800', big ? 'text-sm' : 'text-[11px]')}>
                          {matchVersusLabel(game.match, game.roundIndex, game.matchIndex, getMemberName, game.openDraw)}
                        </div>
                      </>
                    ) : (
                      <span className="text-[10px] text-gray-300">—</span>
                    )}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="rounded-lg border border-gray-200 bg-white">
        <button
          type="button"
          onClick={() => setFull(true)}
          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
        >
          <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
            <CalendarClock className="w-3.5 h-3.5" />
            Rink schedule
          </span>
          <span className="flex items-center gap-1 text-xs font-medium text-emerald-700">
            <Maximize2 className="w-3.5 h-3.5" />
            Full screen
          </span>
        </button>
        <div className="px-2 pb-2" onClick={() => setFull(true)}>{grid(false)}</div>
      </div>

      {full && (
        <div className="fixed inset-0 z-[60] flex flex-col bg-white">
          <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900">{title || 'Match day schedule'}</p>
              {dateLabel && <p className="text-xs text-gray-500">{dateLabel}</p>}
            </div>
            <Button variant="ghost" size="icon" onClick={() => setFull(false)} aria-label="Close">
              <X className="w-5 h-5" />
            </Button>
          </div>
          <div className="flex-1 overflow-auto p-3">{grid(true)}</div>
        </div>
      )}
    </>
  );
}