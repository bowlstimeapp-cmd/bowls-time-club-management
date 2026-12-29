import React, { useState } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Check, MousePointerClick, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatTime12h, matchVersusLabel } from '@/lib/tournamentSchedule';

export default function TournamentSessionBoard({
  sessions,
  rinkCount,
  getMemberName,
  rounds = [],
  onMoveGame,
  onChangeRink,
  onChangeSessionTime,
}) {
  const [selectedGame, setSelectedGame] = useState(null);
  const rinkNumbers = Array.from({ length: rinkCount }, (_, i) => i + 1);
  const selected = selectedGame
    ? sessions.flatMap((s) => s.games).find((g) => g.match.id === selectedGame)
    : null;

  const handleSessionTap = (sessionIndex) => {
    if (!selectedGame) return;
    onMoveGame(selectedGame, sessionIndex);
    setSelectedGame(null);
  };

  const handleGameTap = (game, sessionIndex) => {
    if (selectedGame && selectedGame !== game.match.id) {
      onMoveGame(selectedGame, sessionIndex);
      setSelectedGame(null);
      return;
    }
    setSelectedGame(selectedGame === game.match.id ? null : game.match.id);
  };

  return (
    <div className="space-y-3">
      {selectedGame && (
        <div className="sticky top-0 z-10 flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2">
          <MousePointerClick className="w-4 h-4 text-emerald-700 shrink-0" />
          <p className="min-w-0 flex-1 text-xs text-emerald-800">
            Tap the session you want this game played in.
          </p>
          <Button variant="ghost" size="sm" className="h-7 px-2 text-emerald-800" onClick={() => setSelectedGame(null)}>
            <X className="w-4 h-4" />
          </Button>
        </div>
      )}

      {sessions.map((session) => {
        const isTarget = !!selectedGame && !session.games.some((g) => g.match.id === selectedGame);
        return (
          <div
            key={session.index}
            onClick={() => handleSessionTap(session.index)}
            className={cn(
              'select-none rounded-lg border p-2 transition-colors',
              isTarget
                ? 'border-emerald-400 bg-emerald-50 cursor-pointer'
                : 'border-gray-200 bg-gray-50',
            )}
          >
            <div className="flex items-center justify-between gap-2 px-1 pb-2">
              <span className="text-xs font-semibold text-emerald-700">Session {session.index + 1}</span>
              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <Input
                  type="time"
                  value={session.time}
                  onChange={(e) => onChangeSessionTime(session.index, e.target.value)}
                  className="h-7 w-[96px] px-1.5 text-xs"
                />
                <span className="text-[10px] text-gray-400">{formatTime12h(session.time)}</span>
              </div>
            </div>
            <div className="space-y-2">
              {session.games.map((game) => {
                const isSelected = selectedGame === game.match.id;
                return (
                  <div
                    key={game.match.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleGameTap(game, session.index);
                    }}
                    className={cn(
                      'flex items-center gap-2 rounded-md border bg-white p-2 transition-colors',
                      isSelected
                        ? 'border-emerald-500 ring-2 ring-emerald-300'
                        : 'border-gray-200 active:bg-gray-50',
                    )}
                  >
                    <span
                      className={cn(
                        'shrink-0 w-5 h-5 rounded-full border flex items-center justify-center',
                        isSelected ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-gray-300 text-transparent',
                      )}
                    >
                      <Check className="w-3 h-3" />
                    </span>
                    <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                      <Select
                        value={String(game.rink)}
                        onValueChange={(value) => onChangeRink(game.match.id, Number(value))}
                      >
                        <SelectTrigger className="w-[84px] h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {rinkNumbers.map((n) => (
                            <SelectItem key={n} value={String(n)}>Rink {n}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium text-gray-500">{game.roundName}</div>
                      <div className="text-sm text-gray-900">
                        {matchVersusLabel(game.match, game.roundIndex, game.matchIndex, getMemberName, game.openDraw, rounds)}
                      </div>
                    </div>
                  </div>
                );
              })}
              {session.games.length === 0 && (
                <p className="px-1 pb-1 text-xs text-gray-400">
                  {isTarget ? 'Tap here to play the game in this session' : 'No games in this session'}
                </p>
              )}
              {isTarget && session.games.length > 0 && (
                <p className="px-1 text-xs font-medium text-emerald-700">Tap here to move the game into this session</p>
              )}
            </div>
          </div>
        );
      })}

      {selected && (
        <p className="text-xs text-gray-500 text-center">
          {selected.roundName} game selected. Tap a session above to move it.
        </p>
      )}
    </div>
  );
}