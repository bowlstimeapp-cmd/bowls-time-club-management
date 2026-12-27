import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CalendarClock, Wand2 } from 'lucide-react';
import { buildRoundsWithSessions, formatTime12h } from '@/lib/tournamentSchedule';

export default function TournamentDaySchedule({ bracket, schedule, onChange, getMemberName }) {
  const rinks = schedule?.rinks_available || 4;
  const startTime = schedule?.start_time || '10:00';
  const minutesPerRound = schedule?.minutes_per_round ?? 60;
  const rounds = buildRoundsWithSessions(bracket, schedule);

  const update = (changes) => onChange({ ...schedule, ...changes });

  const autoAssign = (rinkCount = rinks) => {
    const next = {};
    (bracket?.rounds || []).forEach((round) => {
      round.forEach((match, matchIndex) => {
        next[match.id] = (matchIndex % rinkCount) + 1;
      });
    });
    update({ rinks_available: rinkCount, rink_assignments: next });
  };

  const setRink = (matchId, rink) => {
    update({ rink_assignments: { ...(schedule?.rink_assignments || {}), [matchId]: rink } });
  };

  const rinkNumbers = Array.from({ length: rinks }, (_, i) => i + 1);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-emerald-600" />
          Match day schedule
        </CardTitle>
        <CardDescription>
          Every round is played in one session on these rinks. Change a rink to move a game.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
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
            <Label className="text-xs">Mins / round</Label>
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

        <div className="space-y-4">
          {rounds.map((round) => (
            <div key={round.roundIndex}>
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-semibold text-sm text-gray-900">{round.name}</h4>
                <Badge variant="outline" className="text-xs">{formatTime12h(round.startTime)}</Badge>
              </div>
              <div className="space-y-3">
                {round.sessions.map((session) => (
                  <div key={session.index}>
                    {round.sessions.length > 1 && (
                      <div className="text-xs font-semibold text-emerald-700 mb-1">
                        Session {session.index + 1} · {formatTime12h(session.time)}
                      </div>
                    )}
                    <div className="space-y-2">
                      {session.games.map(({ rink, match }) => (
                        <div key={match.id} className="flex items-center gap-2 border rounded-lg p-2">
                          <Select
                            value={String(rink)}
                            onValueChange={(value) => setRink(match.id, Number(value))}
                          >
                            <SelectTrigger className="w-[88px] h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {rinkNumbers.map((n) => <SelectItem key={n} value={String(n)}>Rink {n}</SelectItem>)}
                            </SelectContent>
                          </Select>
                          <span className="text-sm flex-1 min-w-0">
                            {match.player1 ? getMemberName(match.player1) : 'TBD'}
                            <span className="text-gray-400"> vs </span>
                            {match.player2 ? getMemberName(match.player2) : 'TBD'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <Button variant="outline" size="sm" onClick={() => autoAssign()} className="w-full">
          <Wand2 className="w-4 h-4 mr-2" />
          Spread games across rinks
        </Button>
      </CardContent>
    </Card>
  );
}