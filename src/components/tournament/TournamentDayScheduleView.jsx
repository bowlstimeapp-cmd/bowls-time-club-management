import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { CalendarClock } from 'lucide-react';
import { buildDaySessions } from '@/lib/tournamentSchedule';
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
          rounds={bracket?.rounds || []}
          title="Match day schedule"
          dateLabel={dateLabel}
        />
      </CardContent>
    </Card>
  );
}