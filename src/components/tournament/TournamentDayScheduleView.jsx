import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CalendarClock } from 'lucide-react';
import { buildRoundsWithSessions, formatTime12h, matchVersusLabel } from '@/lib/tournamentSchedule';

const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(`${value}T12:00:00`);
  return date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};

export default function TournamentDayScheduleView({ bracket, schedule, getMemberName }) {
  const rounds = buildRoundsWithSessions(bracket, schedule);
  if (rounds.length === 0) return null;
  const dateLabel = formatDate(schedule?.date);

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-emerald-600" />
          Match day schedule
        </CardTitle>
        <CardDescription>
          {dateLabel ? `${dateLabel}. ` : ''}All rounds are played on the day. Find your rink and session time.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {rounds.map((round) => (
          <div key={round.roundIndex} className="rounded-lg border overflow-hidden">
            <div className="flex items-center justify-between bg-gray-50 px-3 py-2">
              <span className="font-semibold text-sm text-gray-900">{round.name}</span>
              <span className="text-xs text-gray-500">{formatTime12h(round.startTime)}</span>
            </div>
            <div className="divide-y">
              {round.sessions.map((session) => (
                <div key={session.index} className="px-3 py-2.5">
                  {round.sessions.length > 1 && (
                    <div className="text-xs font-semibold text-emerald-700 mb-2">
                      Session {session.index + 1} · {formatTime12h(session.time)}
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {session.games.map(({ rink, match, matchIndex }) => (
                      <div key={match.id} className="flex items-start gap-2 text-sm">
                        <Badge variant="outline" className="shrink-0 text-xs">Rink {rink}</Badge>
                        <span className="min-w-0 text-gray-800">
                          {matchVersusLabel(match, round.roundIndex, matchIndex, getMemberName)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}