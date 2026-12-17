import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import SelectedMatchesSection from '@/components/availability/SelectedMatchesSection';
import OpenFixturesSection from '@/components/availability/OpenFixturesSection';
import MatchTypesSection from '@/components/availability/MatchTypesSection';
import UnavailabilityCard from '@/components/profile/UnavailabilityCard';

export default function CompetitionAvailability() {
  const [searchParams] = useSearchParams();
  const clubId = searchParams.get('clubId');

  const [user, setUser] = useState(null);

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  const { data: membership } = useQuery({
    queryKey: ['myMembership', clubId, user?.email],
    queryFn: async () => {
      const m = await base44.entities.ClubMembership.filter({ club_id: clubId, user_email: user.email });
      return m[0];
    },
    enabled: !!clubId && !!user?.email,
  });

  const { data: club } = useQuery({
    queryKey: ['club', clubId],
    queryFn: async () => {
      const clubs = await base44.entities.Club.filter({ id: clubId });
      return clubs[0];
    },
    enabled: !!clubId,
  });

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  const isClubAdmin = membership?.role === 'admin' && membership?.status === 'approved';
  const isSelectorOrAdmin = isClubAdmin || membership?.role === 'selector';
  const memberName = user?.first_name && user?.surname
    ? `${user.first_name} ${user.surname}`
    : user?.full_name || user?.email;

  // Fixtures need the Leagues/Fixtures module; free clubs always see it
  const showFixtures = club?.module_leagues !== false || club?.club_tier === 'free';

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">My Availability</h1>
        <p className="text-sm text-gray-500 mt-1">Your matches, fixtures, match types and holiday dates in one place</p>
      </div>

      <SelectedMatchesSection clubId={clubId} userEmail={user.email} club={club} />

      {showFixtures && (
        <OpenFixturesSection
          clubId={clubId}
          userEmail={user.email}
          memberGender={membership?.gender}
        />
      )}

      <MatchTypesSection
        clubId={clubId}
        userEmail={user.email}
        memberName={memberName}
        club={club}
        isClubAdmin={isClubAdmin}
        isSelectorOrAdmin={isSelectorOrAdmin}
      />

      <UnavailabilityCard
        userEmail={user.email}
        title="Unavailability / holiday dates"
        description="Add dates when you're not available for selection (e.g., holidays)"
      />
    </div>
  );
}