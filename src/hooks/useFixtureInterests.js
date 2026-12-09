import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';

/**
 * Fixture availability for a club.
 * Members get only their own records back; club admins and selectors get
 * everyone's, each with the member's display name.
 * Records carry status ('available' | 'unavailable') and preferred_position.
 */
export default function useFixtureInterests(clubId) {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['fixtureInterests', clubId],
    queryFn: async () => {
      const res = await base44.functions.invoke('getFixtureInterests', { club_id: clubId });
      return res.data || { interests: [], can_see_all: false };
    },
    enabled: !!clubId,
  });

  const setInterest = async (fixtureId, status, preferredPosition = null) => {
    try {
      const res = await base44.functions.invoke('toggleFixtureInterest', {
        club_id: clubId,
        fixture_id: fixtureId,
        status,
        preferred_position: status === 'available' ? preferredPosition : null,
      });
      if (res.data?.error) {
        toast.error(res.data.error);
        return false;
      }
      queryClient.invalidateQueries({ queryKey: ['fixtureInterests', clubId] });
      return true;
    } catch (error) {
      toast.error(error.response?.data?.error || 'Could not update your availability');
      return false;
    }
  };

  const interests = data?.interests || [];

  return {
    interests,
    availableInterests: interests.filter((i) => i.status !== 'unavailable'),
    canSeeAll: !!data?.can_see_all,
    isLoading,
    setInterest,
  };
}