import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CalendarClock, CalendarDays, Loader2, RotateCcw, Wand2 } from 'lucide-react';
import { buildDaySessions } from '@/lib/tournamentSchedule';
import TournamentSessionBoard from '@/components/tournament/TournamentSessionBoard';
import TournamentScheduleGrid from '@/components/tournament/TournamentScheduleGrid';

export default function TournamentDaySchedule({
  bracket,
  schedule,
  onChange,
  getMemberName,
  tournamentId,
  onBookRinks,
  booking = false,
  openDraw = false,
}) {
  const rinks = schedule?.rinks_available || 4;
  const startTime = schedule?.start_time || '10:00';
  const minutesPerRound = schedule?.minutes_per_round ?? 60;
  const date = schedule?.date || '';
  const { sessions } = buildDaySessions(bracket, schedule, openDraw);
  const hasManualSessions = Object.keys(schedule?.session_assignments || {}).length > 0;
  const hasCustomTimes = Object.keys(schedule?.session_times || {}).length > 0;
  const dateLabel = date
    ? new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : null;

  const update = (changes) => onChange({ ...schedule, ...changes });

  const autoAssign = (rinkCount = rinks) => {
    const next = {};
    (bracket?.rounds || []).forEach((round) => {
      round.forEach((match, matchIndex) => {
        next[match.id] = (matchIndex % rinkCount) + 1;
      });
    });
    update({ rinks_available: rinkCount, rink_assignments: next, session_assignments: {} });
  };

  const moveGame = (matchId, sessionIndex) => {
    update({ session_assignments: { ...(schedule?.session_assignments || {}), [matchId]: sessionIndex } });
  };

  const changeRink = (matchId, rink) => {
    update({ rink_assignments: { ...(schedule?.rink_assignments || {}), [matchId]: rink } });
  };

  const changeSessionTime = (index, time) => {
    const next = { ...(schedule?.session_times || {}) };
    if (time) next[index] = time;
    else delete next[index];
    update({ session_times: next });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-emerald-600" />
          Match day schedule
        </CardTitle>
        <CardDescription>
          Tap a game to select it, then tap the session you want it played in. Games in the same session are played at the same time. Change any session's time to override when it starts.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label className="text-xs flex items-center gap-1.5 mb-1">
            <CalendarDays className="w-3.5 h-3.5" />
            Competition day
          </Label>
          <Input
            type="date"
            value={date}
            onChange={(e) => update({ date: e.target.value })}
            className="h-9 text-sm"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <Label className="text-xs">Rinks</Label>
            <select
              value={rinks}
              onChange={(e) => autoAssign(Number(e.target.value))}
              className="w-full h-9 rounded-md border border-input bg-transparent px-2 py-1 text-sm"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <Label className="text-xs">Start time</Label>
            <Input
              type="time"
              value={startTime}
              onChange={(e) => update({ start_time: e.target.value })}
              className="h-9 text-sm"
            />
          </div>
          <div>
            <Label className="text-xs">Mins / session</Label>
            <Input
              type="number"
              min={0}
              step={5}
              value={minutesPerRound}
              onChange={(e) => update({ minutes_per_round: Number(e.target.value) })}
              className="h-9 text-sm"
            />
          </div>
        </div>

        <TournamentSessionBoard
          sessions={sessions}
          rinkCount={rinks}
          getMemberName={getMemberName}
          rounds={bracket?.rounds || []}
          onMoveGame={moveGame}
          onChangeRink={changeRink}
          onChangeSessionTime={changeSessionTime}
        />

        <TournamentScheduleGrid
          sessions={sessions}
          rinkCount={rinks}
          getMemberName={getMemberName}
          rounds={bracket?.rounds || []}
          title="Match day schedule"
          dateLabel={dateLabel}
        />

        <div className="grid grid-cols-1 gap-2">
          <Button variant="outline" size="sm" onClick={() => autoAssign()}>
            <Wand2 className="w-4 h-4 mr-2" />
            Spread games across rinks
          </Button>
          {hasManualSessions && (
            <Button variant="ghost" size="sm" onClick={() => update({ session_assignments: {} })}>
              <RotateCcw className="w-4 h-4 mr-2" />
              Reset sessions to the default order
            </Button>
          )}
          {hasCustomTimes && (
            <Button variant="ghost" size="sm" onClick={() => update({ session_times: {} })}>
              <RotateCcw className="w-4 h-4 mr-2" />
              Reset session times
            </Button>
          )}
        </div>

        <div className="border-t pt-3 space-y-2">
          <Button
            onClick={onBookRinks}
            disabled={booking || !date || !tournamentId}
            className="w-full bg-emerald-600 hover:bg-emerald-700"
          >
            {booking ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CalendarDays className="w-4 h-4 mr-2" />}
            Book rinks for this day
          </Button>
          <p className="text-xs text-gray-500 text-center">
            {!tournamentId
              ? 'Save the tournament first, then book the rinks.'
              : !date
                ? 'Choose the competition day to book the rinks.'
                : 'Books every rink used, from the first session to the last.'}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}