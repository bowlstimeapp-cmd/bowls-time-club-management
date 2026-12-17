import React, { useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar, CalendarDays, Clock, Loader2 } from 'lucide-react';
import { format, parseISO, startOfDay } from 'date-fns';
import { cn } from '@/lib/utils';
import useFixtureInterests from '@/hooks/useFixtureInterests';
import useClubCompetitions from '@/hooks/useClubCompetitions';
import { memberMatchesFixtureGender } from '@/lib/fixtureGender';

const NO_PREFERENCE = 'none';

const POSITION_OPTIONS = [
  { value: NO_PREFERENCE, label: 'No preference' },
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '3', label: '3' },
  { value: 'skip', label: 'Skip' },
];

/** Upcoming broadcast fixtures open to the member's gender, with sign-up controls. */
export default function OpenFixturesSection({ clubId, userEmail, memberGender }) {
  const todayStr = format(startOfDay(new Date()), 'yyyy-MM-dd');
  const [busyId, setBusyId] = useState(null);

  const { data: fixtures = [], isLoading } = useQuery({
    queryKey: ['upcomingClubFixtures', clubId],
    queryFn: async () => {
      const all = await base44.entities.ClubFixture.filter({ club_id: clubId }, 'date', 200);
      return all.filter(f => f.date >= todayStr && f.broadcast === true);
    },
    enabled: !!clubId,
  });

  const { clubCompetitions, platformCompetitions } = useClubCompetitions(clubId);
  const { interests, setInterest } = useFixtureInterests(clubId);

  const competitionMap = useMemo(() => {
    const map = {};
    [...clubCompetitions, ...platformCompetitions].forEach(c => { map[c.id] = c; });
    return map;
  }, [clubCompetitions, platformCompetitions]);

  const myRecords = useMemo(() => {
    const map = {};
    interests.filter(i => i.user_email === userEmail).forEach(i => { map[i.fixture_id] = i; });
    return map;
  }, [interests, userEmail]);

  const visibleFixtures = useMemo(
    () => fixtures.filter(f => memberMatchesFixtureGender(f.gender, memberGender)),
    [fixtures, memberGender]
  );

  const apply = async (fixtureId, status, position) => {
    setBusyId(fixtureId);
    try {
      await setInterest(fixtureId, status, position);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-emerald-600" />
          Fixtures open for selection
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="p-4 space-y-3"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
        ) : visibleFixtures.length === 0 ? (
          <p className="p-5 text-center text-sm text-gray-400">No fixtures are open for sign-up right now.</p>
        ) : (
          <div className="divide-y">
            {visibleFixtures.map(fixture => {
              const record = myRecords[fixture.id];
              const current = record?.status === 'available' || record?.status === 'unavailable' ? record.status : null;
              const busy = busyId === fixture.id;
              const competitionName = competitionMap[fixture.competition_id]?.name;

              return (
                <div key={fixture.id} className="p-4">
                  <p className="font-medium text-sm text-gray-900">
                    {competitionName || 'Fixture'}
                    {fixture.opponent ? <span className="text-gray-400"> vs </span> : null}
                    {fixture.opponent || ''}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-gray-500">
                    <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{format(parseISO(fixture.date), 'd MMM yyyy')}</span>
                    {fixture.time && <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{fixture.time}</span>}
                    {fixture.venue && <span>{fixture.venue}</span>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => apply(fixture.id, current === 'available' ? null : 'available', current === 'available' ? null : (record?.preferred_position || null))}
                      disabled={busy}
                      className={cn(
                        'inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 px-4 text-sm font-semibold transition-colors',
                        current === 'available'
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                      )}
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Consider me'}
                    </button>
                    <button
                      type="button"
                      onClick={() => apply(fixture.id, current === 'unavailable' ? null : 'unavailable', null)}
                      disabled={busy}
                      className={cn(
                        'inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 px-4 text-sm font-semibold transition-colors',
                        current === 'unavailable'
                          ? 'border-red-600 bg-red-600 text-white'
                          : 'border-red-200 bg-white text-red-700 hover:bg-red-50'
                      )}
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Not this one'}
                    </button>

                    {current === 'available' && (
                      <Select
                        value={record?.preferred_position || NO_PREFERENCE}
                        onValueChange={(value) => apply(fixture.id, 'available', value === NO_PREFERENCE ? null : value)}
                        disabled={busy}
                      >
                        <SelectTrigger className="h-11 w-full sm:w-[190px] bg-white" aria-label="Preferred position">
                          <SelectValue placeholder="No preference" />
                        </SelectTrigger>
                        <SelectContent>
                          {POSITION_OPTIONS.map(option => (
                            <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}