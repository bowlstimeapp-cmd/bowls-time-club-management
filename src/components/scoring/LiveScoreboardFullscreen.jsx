import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';

const num = (value) => (value === '' || value === undefined || value === null ? '–' : value);

const totalOf = (scores) =>
  Object.values(scores || {}).reduce((sum, score) => sum + (parseInt(score) || 0), 0);

/**
 * Full screen scoreboard for live scoring — every rink's score on one screen,
 * laid out like the club's TV rink display so nothing has to be scrolled.
 */
export default function LiveScoreboardFullscreen({
  title,
  subtitle,
  clubName,
  opponentName,
  matches = [],
  clubScores = {},
  oppositionScores = {},
  ends = {},
  isTopClub = false,
  playersByMatch = {},
  onClose,
}) {
  const containerRef = useRef(null);
  const [deviceFullscreen, setDeviceFullscreen] = useState(false);

  const enterFullscreen = () => {
    const el = containerRef.current;
    if (!el?.requestFullscreen) return;
    const result = el.requestFullscreen();
    if (result?.catch) result.catch(() => {});
  };

  const exitFullscreen = () => {
    if (document.fullscreenElement && document.exitFullscreen) {
      const result = document.exitFullscreen();
      if (result?.catch) result.catch(() => {});
    }
  };

  // Ask the browser for true full screen straight away (layout effect keeps the
  // click's user activation), and hand full screen back when the view closes.
  useLayoutEffect(() => {
    enterFullscreen();
    const onChange = () => setDeviceFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) exitFullscreen();
    };
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const count = matches.length || 1;
  const columns = count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 2 : count <= 6 ? 3 : 4;

  const clubTotal = totalOf(clubScores);
  const oppositionTotal = totalOf(oppositionScores);
  const endsTotal = totalOf(ends);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[60] flex flex-col select-none bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-950 text-white"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-3 sm:px-5 py-2 shrink-0 border-b border-white/10">
        <div className="min-w-0">
          <p className="truncate font-bold leading-tight text-[clamp(0.9rem,2.6vh,1.5rem)]">{title}</p>
          {subtitle && (
            <p className="truncate text-emerald-200/80 text-[clamp(0.6rem,1.6vh,0.9rem)]">{subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={deviceFullscreen ? exitFullscreen : enterFullscreen}
            aria-label={deviceFullscreen ? 'Exit full screen' : 'Enter full screen'}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
          >
            {deviceFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close full screen scores"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Totals */}
      <div className="grid grid-cols-3 items-center gap-2 px-3 sm:px-5 py-2 shrink-0 bg-emerald-900/50">
        <div className="text-center min-w-0">
          <p className="truncate font-semibold uppercase tracking-wide text-emerald-200 text-[clamp(0.55rem,1.5vh,0.85rem)]">
            {clubName}
          </p>
          <p className="font-bold leading-none tabular-nums text-[clamp(1.4rem,5vh,3rem)]">{clubTotal}</p>
        </div>
        <div className="text-center min-w-0">
          <p className="truncate font-semibold uppercase tracking-wide text-emerald-200 text-[clamp(0.55rem,1.5vh,0.85rem)]">
            Ends
          </p>
          <p className="font-bold leading-none tabular-nums text-[clamp(1.1rem,3.6vh,2.2rem)]">{endsTotal}</p>
        </div>
        <div className="text-center min-w-0">
          <p className="truncate font-semibold uppercase tracking-wide text-emerald-200 text-[clamp(0.55rem,1.5vh,0.85rem)]">
            {opponentName}
          </p>
          <p className="font-bold leading-none tabular-nums text-[clamp(1.4rem,5vh,3rem)]">{oppositionTotal}</p>
        </div>
      </div>

      {/* One tile per rink, all on screen */}
      <div
        className="flex-1 min-h-0 grid gap-1.5 sm:gap-3 p-1.5 sm:p-3"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridAutoRows: 'minmax(0, 1fr)' }}
      >
        {matches.map((match) => {
          const clubVal = parseInt(clubScores[match.key]) || 0;
          const oppVal = parseInt(oppositionScores[match.key]) || 0;
          const rinkName = isTopClub ? match.label : `Rink ${match.label}`;
          const players = playersByMatch[match.key] || {};
          const clubPlayers = players.club || [];
          const oppPlayers = players.opposition || [];
          return (
            <div
              key={match.key}
              className="flex min-h-0 flex-col rounded-2xl bg-white/10 p-2 ring-1 ring-white/15"
            >
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="truncate font-bold uppercase tracking-widest text-emerald-200 text-[clamp(0.55rem,1.5vh,0.85rem)]">
                  {rinkName}
                </span>
                {match.badge && (
                  <span className="shrink-0 rounded-full bg-white/20 px-1.5 text-[clamp(0.45rem,1.2vh,0.65rem)] font-semibold uppercase">
                    {match.badge}
                  </span>
                )}
              </div>

              <div className="grid shrink-0 grid-cols-3 items-center gap-1 text-center">
                <p className={`font-bold leading-none tabular-nums text-[clamp(1.1rem,6vh,2.75rem)] ${oppVal > clubVal ? 'text-white/50' : 'text-white'}`}>
                  {num(clubScores[match.key])}
                </p>
                <p className="font-bold leading-none tabular-nums text-emerald-200 text-[clamp(0.9rem,3.4vh,1.6rem)]">
                  {num(ends[match.key])}
                </p>
                <p className={`font-bold leading-none tabular-nums text-[clamp(1.1rem,6vh,2.75rem)] ${clubVal > oppVal ? 'text-white/50' : 'text-white'}`}>
                  {num(oppositionScores[match.key])}
                </p>
              </div>

              <div className="grid grid-cols-3 shrink-0 text-center uppercase tracking-wide text-white/45 text-[clamp(0.4rem,1.1vh,0.6rem)]">
                <span className="truncate">Club</span>
                <span>Ends</span>
                <span className="truncate">Opp</span>
              </div>

              {(clubPlayers.length > 0 || oppPlayers.length > 0) && (
                <div className="mt-1 grid flex-1 min-h-0 grid-cols-2 gap-1.5 overflow-hidden border-t border-white/10 pt-1">
                  <div className="min-w-0 space-y-px">
                    {clubPlayers.map((player) => (
                      <p
                        key={`club-${player.pos}`}
                        className="truncate leading-tight text-white/85 text-[clamp(0.45rem,1.5vh,0.8rem)]"
                      >
                        <span className="mr-1 font-semibold text-emerald-300/70 text-[clamp(0.4rem,1.2vh,0.65rem)]">
                          {player.pos}
                        </span>
                        {player.name}
                      </p>
                    ))}
                  </div>
                  <div className="min-w-0 space-y-px text-right">
                    {oppPlayers.map((player) => (
                      <p
                        key={`opp-${player.pos}`}
                        className="truncate leading-tight text-white/60 text-[clamp(0.45rem,1.5vh,0.8rem)]"
                      >
                        {player.name}
                        <span className="ml-1 font-semibold text-white/35 text-[clamp(0.4rem,1.2vh,0.65rem)]">
                          {player.pos}
                        </span>
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}