import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { createPageUrl } from '@/utils';
import ClubFixturesPanel from '@/components/fixtures/ClubFixturesPanel';

/**
 * Fixtures now live as a tab inside the Selection page. This route only renders
 * its own page for clubs that have leagues enabled but the Selection module
 * turned off — every other club is redirected to Selection?tab=fixtures.
 */
export default function ClubFixtures() {
  const [searchParams] = useSearchParams();
  const clubId = searchParams.get('clubId');

  const { data: club, isLoading } = useQuery({
    queryKey: ['club', clubId],
    queryFn: async () => { const c = await base44.entities.Club.filter({ id: clubId }); return c[0]; },
    enabled: !!clubId,
  });

  if (!clubId) return <Navigate to={createPageUrl('ClubSelector')} replace />;

  if (isLoading || !club) {
    return <div className="flex items-center justify-center min-h-[400px]"><Loader2 className="w-8 h-8 animate-spin text-gray-400" /></div>;
  }

  const selectionAvailable = club.module_selection !== false || club.club_tier === 'free';
  if (selectionAvailable) {
    return <Navigate to={createPageUrl('Selection') + `?clubId=${clubId}&tab=fixtures`} replace />;
  }

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Fixtures</h1>
        <p className="text-sm text-gray-500 mt-1">Club fixture list with rink booking and auto-draft selection</p>
      </div>
      <ClubFixturesPanel clubId={clubId} />
    </div>
  );
}