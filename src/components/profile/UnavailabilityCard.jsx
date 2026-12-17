import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Calendar, Loader2, Plus, Trash2 } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { toast } from 'sonner';

/**
 * A member's holiday / unavailability date ranges.
 * Shared by My Profile and My Availability so the two never drift apart.
 * Adding a range syncs it into My Teams; removing one rebuilds the list there,
 * so a deleted range never stays behind.
 */
export default function UnavailabilityCard({
  userEmail,
  title = 'Unavailability',
  description = "Add dates when you're not available for selection (e.g., holidays)",
  className,
}) {
  const queryClient = useQueryClient();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { data: unavailabilities = [], isLoading } = useQuery({
    queryKey: ['myUnavailabilities', userEmail],
    queryFn: () => base44.entities.UserUnavailability.filter({ user_email: userEmail }, 'start_date'),
    enabled: !!userEmail,
  });

  const addMutation = useMutation({
    mutationFn: (data) => base44.entities.UserUnavailability.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myUnavailabilities'] });
      toast.success('Unavailability added');
      base44.functions.invoke('syncPlayerUnavailability', {
        user_email: userEmail,
        new_range: { start_date: startDate, end_date: endDate },
      }).catch(() => {});
      setStartDate('');
      setEndDate('');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.UserUnavailability.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myUnavailabilities'] });
      toast.success('Unavailability removed');
      // Rebuild the player's unavailable dates in My Teams from what is left
      base44.functions.invoke('syncPlayerUnavailability', {
        user_email: userEmail,
        replace: true,
        notify: false,
      }).catch(() => {});
    },
  });

  const handleAdd = () => {
    if (!startDate || !endDate) {
      toast.error('Please select both start and end dates');
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      toast.error('End date must be after start date');
      return;
    }
    addMutation.mutate({ user_email: userEmail, start_date: startDate, end_date: endDate });
  };

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-emerald-600" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <Label>Start Date</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="flex-1">
            <Label>End Date</Label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div className="flex items-end">
            <Button onClick={handleAdd} disabled={addMutation.isPending} className="bg-emerald-600 hover:bg-emerald-700">
              {addMutation.isPending ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Plus className="w-4 h-4 mr-1" />}Add
            </Button>
          </div>
        </div>
        {isLoading ? (
          <div className="text-center py-4"><Loader2 className="w-6 h-6 animate-spin mx-auto text-gray-400" /></div>
        ) : unavailabilities.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-4">No unavailability dates set</p>
        ) : (
          <div className="space-y-2">
            {unavailabilities.map(item => (
              <div key={item.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <span className="text-sm">
                  {format(parseISO(item.start_date), 'd MMM yyyy')}
                  {item.start_date !== item.end_date && <> to {format(parseISO(item.end_date), 'd MMM yyyy')}</>}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => deleteMutation.mutate(item.id)}
                  disabled={deleteMutation.isPending}
                  className="text-red-600 hover:bg-red-50"
                  aria-label="Remove these dates"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}