import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CalendarClock, Clock, Maximize2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatTime12h, matchVersusLabel } from '@/lib/tournamentSchedule';

const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' && window.innerWidth < 640);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);
  return isMobile;
};

/**
 * The match day schedule laid out exactly like the rink booking grid: times down
 * the side, one column per rink. Tap it to open the same grid full screen.
 */
export default function TournamentScheduleGrid({
  sessions = [],
  rinkCount = 4,
  getMemberName,
  rounds = [],
  title,
  dateLabel,
}) {
  const [full, setFull] = useState(false);
  const isMobile = useIsMobile();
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

  const grid = (big) => {
    const timeColWidth = big || !isMobile ? 120 : 72;
    const gridGap = big || !isMobile ? 8 : 4;
    const cellHeight = big ? 'min-h-[84px]' : 'min-h-[64px] lg:min-h-[80px]';
    const columns = `${timeColWidth}px repeat(${rinkNumbers.length}, minmax(70px, 1fr))`;

    return (
      <div className="overflow-x-auto">
        <div style={{ minWidth: `${timeColWidth + rinkNumbers.length * 80}px` }}>
          {/* Header */}
          <div className="grid mb-3" style={{ gridTemplateColumns: columns, gap: `${gridGap}px` }}>
            <div className={cn(
              'font-medium text-gray-500 flex items-center gap-1',
              big || !isMobile ? 'p-3 text-sm' : 'p-1 text-xs',
            )}>
              <Clock className={big || !isMobile ? 'w-4 h-4 shrink-0' : 'w-3 h-3 shrink-0'} />
              <span>Time</span>
            </div>
            {rinkNumbers.map((rink) => (
              <div key={`head-${rink}`} className="p-3 text-center">
                <span className="text-sm font-semibold text-gray-700">Rink {rink}</span>
              </div>
            ))}
          </div>

          {/* Sessions */}
          <div className="space-y-2">
            {played.map((session) => (
              <div
                key={session.index}
                className="grid"
                style={{ gridTemplateColumns: columns, gap: `${gridGap}px` }}
              >
                <div className={cn(
                  'text-gray-600 font-medium flex items-center leading-tight',
                  big || !isMobile ? 'p-3 text-sm' : 'p-1 text-[10px]',
                )}>
                  {formatTime12h(session.time)}
                </div>
                {rinkNumbers.map((rink) => {
                  const game = session.games.find((g) => g.rink === rink);
                  if (!game) {
                    return (
                      <div
                        key={`${session.index}-${rink}`}
                        className={cn('rounded-xl border-2 border-emerald-200 bg-white w-full', cellHeight)}
                      />
                    );
                  }
                  const versus = matchVersusLabel(
                    game.match,
                    game.roundIndex,
                    game.matchIndex,
                    getMemberName,
                    game.openDraw,
                    rounds,
                  );
                  return (
                    <div
                      key={`${session.index}-${rink}`}
                      title={`${game.roundName}: ${versus}`}
                      className={cn(
                        'p-2 rounded-xl border-2 border-emerald-600 bg-emerald-500 text-white relative w-full text-left',
                        cellHeight,
                      )}
                    >
                      <span className={cn('block font-semibold truncate leading-tight', big ? 'text-sm' : 'text-xs')}>
                        {game.roundName}
                      </span>
                      <span className={cn('block opacity-90 truncate leading-tight', big ? 'text-xs' : 'text-[10px] lg:text-xs')}>
                        {versus}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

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