import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Plus, ShieldCheck, Users } from 'lucide-react';
import useClubSquads from '@/hooks/useClubSquads';
import SquadCard from '@/components/selection/SquadCard';
import SquadEditorForm from '@/components/selection/SquadEditorForm';
import { useConfirm } from '@/lib/ConfirmContext';

/** Manage club squads on a full page — same squads as the Selection page dialog. */
export default function Squads() {
  const [searchParams] = useSearchParams();
  const clubId = searchParams.get('clubId');
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [user, setUser] = useState(null);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    base44.auth.me().then(setUser);
  }, []);

  useEffect(() => {
    if (!clubId) navigate(createPageUrl('ClubSelector'));
  }, [clubId, navigate]);

  const { data: club } = useQuery({
    queryKey: ['club', clubId],
    queryFn: async () => {
      const clubs = await base44.entities.Club.filter({ id: clubId });
      return clubs[0];
    },
    enabled: !!clubId,
  });

  const { data: membership, isLoading: membershipLoading } = useQuery({
    queryKey: ['myMembership', clubId, user?.email],
    queryFn: async () => {
      const memberships = await base44.entities.ClubMembership.filter({
        club_id: clubId,
        user_email: user.email,
      });
      return memberships[0];
    },
    enabled: !!clubId && !!user?.email,
  });

  const isSA = membership?.role === 'selector' || membership?.role === 'admin' || user?.role === 'admin';

  const { data: members = [] } = useQuery({
    queryKey: ['clubMembers', clubId],
    queryFn: () => base44.entities.ClubMembership.filter({ club_id: clubId, status: 'approved' }),
    enabled: !!clubId && isSA,
  });

  const { squads, isLoading, saveSquad, deleteSquad } = useClubSquads(clubId, isSA);

  const save = async ({ name, memberIds }) => {
    if (!editing) return;
    setSaving(true);
    try {
      const ok = await saveSquad({ id: editing.id, name, memberIds });
      if (ok) setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (squad) => {
    const ok = await confirm({
      title: 'Delete this squad?',
      description: `"${squad.name}" is removed. Team sheets keep their players but lose the squad link.`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    await deleteSquad(squad.id);
  };

  if (!clubId) return null;

  if (!user || membershipLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
      </div>
    );
  }

  if (!isSA) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="max-w-md text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-red-100 flex items-center justify-center">
            <ShieldCheck className="w-8 h-8 text-red-500" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Selectors only</h1>
          <p className="text-gray-600 mb-6">Squads can only be managed by club admins and selectors.</p>
          <Link to={createPageUrl('Selection') + `?clubId=${clubId}`}>
            <Button className="bg-emerald-600 hover:bg-emerald-700">Back to Selection</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-1">Squads</h1>
            <p className="text-gray-600">
              {club?.name ? `${club.name} • ` : ''}Named groups of members to pick a team from
            </p>
          </div>
          {!editing && (
            <Button
              onClick={() => setEditing({ id: null, name: '', memberIds: [] })}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add squad
            </Button>
          )}
        </div>

        {editing && (
          <div className="mb-6">
            <SquadEditorForm
              key={editing.id || 'new'}
              members={members}
              initial={editing}
              onSave={save}
              onCancel={() => setEditing(null)}
              saving={saving}
            />
          </div>
        )}

        {isLoading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
          </div>
        ) : squads.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white py-12 text-center">
            <Users className="w-12 h-12 mx-auto mb-3 text-gray-300" />
            <h3 className="text-lg font-medium text-gray-900 mb-1">No squads yet</h3>
            <p className="text-gray-500">Create a squad to group members for team selection.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {squads.map((squad) => (
              <SquadCard
                key={squad.id}
                squad={squad}
                members={members}
                onEdit={(s) => setEditing({ id: s.id, name: s.name, memberIds: s.member_ids || [] })}
                onDelete={remove}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}