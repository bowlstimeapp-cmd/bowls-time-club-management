import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';

/** Club squads — named groups of members, managed through manageSquads. */
export default function useClubSquads(clubId, enabled = true) {
  const queryClient = useQueryClient();

  const { data: squads = [], isLoading } = useQuery({
    queryKey: ['clubSquads', clubId],
    queryFn: async () => {
      const res = await base44.functions.invoke('manageSquads', { club_id: clubId, action: 'list' });
      return res.data?.squads || [];
    },
    enabled: !!clubId && enabled,
  });

  const saveSquad = async ({ id, name, memberIds }) => {
    const res = await base44.functions.invoke('manageSquads', {
      club_id: clubId,
      action: id ? 'update' : 'create',
      squad_id: id,
      name,
      member_ids: memberIds,
    });
    if (res.data?.error) {
      toast.error(res.data.error);
      return false;
    }
    queryClient.invalidateQueries({ queryKey: ['clubSquads', clubId] });
    return true;
  };

  const deleteSquad = async (id) => {
    const res = await base44.functions.invoke('manageSquads', {
      club_id: clubId, action: 'delete', squad_id: id,
    });
    if (res.data?.error) {
      toast.error(res.data.error);
      return false;
    }
    queryClient.invalidateQueries({ queryKey: ['clubSquads', clubId] });
    return true;
  };

  return { squads, isLoading, saveSquad, deleteSquad };
}