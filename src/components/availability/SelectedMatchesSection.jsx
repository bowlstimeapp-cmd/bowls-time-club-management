import React, { useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Calendar, CheckCircle, XCircle, Clock, MapPin, Users } from 'lucide-react';
import { format, parseISO, startOfDay } from 'date-fns';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import FoodChoiceSelect from '@/components/selection/FoodChoiceSelect';

/**
 * Upcoming published matches the member is picked for (player or named reserve).
 * Answers are the same MemberAvailability records the dashboard and Selection use.
 */
export default function SelectedMatchesSection({ clubId, userEmail, club }) {
  const queryClient = useQueryClient();
  const todayStr = format(startOfDay(new Date()), 'yyyy-MM-dd');

  const { data: selections = [], isLoading } = useQuery({
    queryKey: ['mySelectedMatches', clubId],
    queryFn: () => base44.entities.TeamSelection.filter({ club_id: clubId, status: 'published' }),
    enabled: !!clubId,
  });

  const { data: myAvailabilities = [] } = useQuery({
    queryKey: ['myAvailabilities', clubId, userEmail],
    queryFn: () => base44.entities.MemberAvailability.filter({ club_id: clubId, user_email: userEmail }),
    enabled: !!clubId && !!userEmail,
  });

  const mySelections = useMemo(() => {
    if (!userEmail || !selections.length) return [];
    return selections
      .filter(sel => {
        if (!sel.match_date) return false;
        if (sel.match_date < todayStr) return false;
        if (sel.is_archived) return false;
        // Players and named reserves both appear; reserves are never players
        if (sel.selections && Object.values(sel.selections).includes(userEmail)) return true;
        return sel.pick_reserves === true && sel.reserves_mode === 'named' &&
          (sel.reserves || []).some(r => r && r.email === userEmail);
      })
      .sort((a, b) => a.match_date.localeCompare(b.match_date));
  }, [selections, userEmail, todayStr]);

  const setAvailability = useMutation({
    mutationFn: async ({ selectionId, isAvailable }) => {
      const existing = myAvailabilities.find(a => a.selection_id === selectionId);
      if (existing) {
        return base44.entities.MemberAvailability.update(existing.id, {
          is_available: isAvailable,
          ...(isAvailable === false ? { food_choice: null } : {}),
        });
      }
      return base44.entities.MemberAvailability.create({
        club_id: clubId,
        selection_id: selectionId,
        user_email: userEmail,
        is_available: isAvailable,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myAvailabilities'] });
      queryClient.invalidateQueries({ queryKey: ['allAvailabilities'] });
      toast.success('Availability updated');
    },
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-600" />
          Your selected matches
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="p-4 space-y-3"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
        ) : mySelections.length === 0 ? (
          <p className="p-5 text-center text-sm text-gray-400">You have no upcoming match selections.</p>
        ) : (
          <div className="divide-y">
            {mySelections.map(sel => {
              const record = myAvailabilities.find(a => a.selection_id === sel.id);
              const isReserve = !(sel.selections && Object.values(sel.selections).includes(userEmail));
              return (
                <div key={sel.id} className="p-4">
                  <div className="mb-2">
                    <p className="font-semibold text-gray-900 text-sm">{sel.match_name || sel.competition}</p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-gray-500">
                      <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{format(parseISO(sel.match_date), 'd MMM yyyy')}</span>
                      {isReserve && <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-xs">Reserve</Badge>}
                      {sel.match_start_time && <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{sel.match_start_time}</span>}
                      {sel.opponent && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />vs {sel.opponent}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant={record?.is_available === true ? 'default' : 'outline'}
                      className={cn(record?.is_available === true && 'bg-emerald-600 hover:bg-emerald-700')}
                      onClick={() => setAvailability.mutate({ selectionId: sel.id, isAvailable: true })}
                      disabled={setAvailability.isPending}
                    >
                      <CheckCircle className="w-4 h-4 mr-1" />Available
                    </Button>
                    <Button
                      size="sm"
                      variant={record?.is_available === false ? 'default' : 'outline'}
                      className={cn(record?.is_available === false && 'bg-red-600 hover:bg-red-700')}
                      onClick={() => setAvailability.mutate({ selectionId: sel.id, isAvailable: false })}
                      disabled={setAvailability.isPending}
                    >
                      <XCircle className="w-4 h-4 mr-1" />Unavailable
                    </Button>
                    {record?.is_available === undefined && (
                      <span className="text-xs font-medium text-amber-600">Not answered yet</span>
                    )}
                  </div>

                  <FoodChoiceSelect
                    club={club}
                    selection={sel}
                    email={userEmail}
                    availability={record}
                    onSaved={() => queryClient.invalidateQueries({ queryKey: ['myAvailabilities'] })}
                    className="mt-2"
                  />
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}