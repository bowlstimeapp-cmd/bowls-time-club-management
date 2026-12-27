import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CalendarClock } from 'lucide-react';
import { buildDaySessions, formatTime12h, matchVersusLabel } from '@/lib/tournamentSchedule';
import TournamentScheduleGrid from '@/components/tournament/TournamentScheduleGrid';

const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(`${value}T12:00:00`);
  return date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};

export default function TournamentDayScheduleView({ bracket, schedule, getMemberName, openDraw = false }) {
  const { sessions } = buildDaySessions(bracket, schedule, openDraw);
  const played = sessions.filter((session) => session.games.length > 0);
  if (played.length === 0) return null;
  const dateLabel = formatDate(schedule?.date);

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-emerald-600" />
          Match day schedule
        </CardTitle>
        <CardDescription>
          {dateLabel ? `${dateLabel}. ` : ''}Games in the same session are played at the same time.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <TournamentScheduleGrid
          sessions={sessions}
          rinkCount={schedule?.rinks_available || 4}
          getMemberName={getMemberName}
          title="Match day schedule"
          dateLabel={dateLabel}
        />
        {played.map((session) => (
          <div key={session.index} className="rounded-lg border overflow-hidden">
            <div className="flex items-center justify-between bg-gray-50 px-3 py-2">
              <span className="font-semibold text-sm text-gray-900">Session {session.index + 1}</span>
              <span className="text-xs text-gray-500">{formatTime12h(session.time)}</span>
            </div>
            <div className="px-3 py-2.5 space-y-1.5">
              {session.games.map((game) => (
                <div key={game.match.id} className="flex items-start gap-2 text-sm">
                  <Badge variant="outline" className="shrink-0 text-xs">Rink {game.rink}</Badge>
                  <span className="min-w-0 text-gray-800">
                    <span className="text-xs text-gray-500">{game.roundName}: </span>
                    {matchVersusLabel(game.match, game.roundIndex, game.matchIndex, getMemberName, game.openDraw)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}