import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Loader2, GripVertical, ArrowUpDown } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { Button } from '@/components/ui/button';
import SelectedMatchesSection from '@/components/availability/SelectedMatchesSection';
import OpenFixturesSection from '@/components/availability/OpenFixturesSection';
import MatchTypesSection from '@/components/availability/MatchTypesSection';
import UnavailabilityCard from '@/components/profile/UnavailabilityCard';
import {
  DEFAULT_AVAILABILITY_ORDER,
  getStoredAvailabilityOrder,
  saveAvailabilityOrder,
} from '@/lib/availabilitySectionOrder';

export default function CompetitionAvailability() {
  const [searchParams] = useSearchParams();
  const clubId = searchParams.get('clubId');

  const [user, setUser] = useState(null);
  const [sectionOrder, setSectionOrder] = useState(DEFAULT_AVAILABILITY_ORDER);
  const [reordering, setReordering] = useState(false);

  useEffect(() => {
    base44.auth.me()
      .then((currentUser) => {
        setUser(currentUser);
        setSectionOrder(getStoredAvailabilityOrder(currentUser));
      })
      .catch(() => {});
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

  // Only the sections this member can actually see are draggable
  const visibleOrder = sectionOrder.filter(id => id !== 'fixtures' || showFixtures);

  const sectionContent = {
    matches: <SelectedMatchesSection clubId={clubId} userEmail={user.email} club={club} />,
    fixtures: showFixtures ? (
      <OpenFixturesSection
        clubId={clubId}
        userEmail={user.email}
        memberGender={membership?.gender}
      />
    ) : null,
    matchTypes: (
      <MatchTypesSection
        clubId={clubId}
        userEmail={user.email}
        memberName={memberName}
        club={club}
        isClubAdmin={isClubAdmin}
        isSelectorOrAdmin={isSelectorOrAdmin}
      />
    ),
    holidays: (
      <UnavailabilityCard
        userEmail={user.email}
        title="Unavailability / holiday dates"
        description="Add dates when you're not available for selection (e.g., holidays)"
      />
    ),
  };

  const handleDragEnd = (result) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    const nextVisible = Array.from(visibleOrder);
    const [moved] = nextVisible.splice(result.source.index, 1);
    nextVisible.splice(result.destination.index, 0, moved);

    // Put any hidden sections back where they were relative to the visible ones
    let cursor = 0;
    const nextFull = sectionOrder.map((id) => {
      if (!visibleOrder.includes(id)) return id;
      const replacement = nextVisible[cursor];
      cursor += 1;
      return replacement;
    });

    setSectionOrder(nextFull);
    saveAvailabilityOrder(nextFull, user.email).catch(() => {});
  };

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Availability</h1>
          <p className="text-sm text-gray-500 mt-1">Your matches, fixtures, match types and holiday dates in one place</p>
        </div>
        <Button
          variant={reordering ? 'default' : 'outline'}
          size="sm"
          className={reordering ? 'bg-emerald-600 hover:bg-emerald-700 text-white shrink-0' : 'text-gray-600 shrink-0'}
          onClick={() => setReordering(r => !r)}
        >
          <ArrowUpDown className="w-3.5 h-3.5 mr-1.5" />
          {reordering ? 'Done' : 'Rearrange'}
        </Button>
      </div>

      {reordering && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm text-emerald-800">
          Drag a section by its handle to move it up or down. Your order is saved to your account.
        </div>
      )}

      <DragDropContext onDragEnd={handleDragEnd}>
        <Droppable droppableId="availability-sections" isDropDisabled={!reordering}>
          {(provided) => (
            <div ref={provided.innerRef} {...provided.droppableProps} className="space-y-6">
              {visibleOrder.map((sectionId, index) => {
                const content = sectionContent[sectionId];
                if (!content) return null;
                return (
                  <Draggable
                    key={sectionId}
                    draggableId={sectionId}
                    index={index}
                    isDragDisabled={!reordering}
                  >
                    {(dragProvided, snapshot) => (
                      <div
                        ref={dragProvided.innerRef}
                        {...dragProvided.draggableProps}
                        className={snapshot.isDragging ? 'shadow-xl rounded-2xl' : ''}
                      >
                        {reordering && (
                          <div
                            {...dragProvided.dragHandleProps}
                            className="flex items-center gap-2 mb-1 px-2 py-2 rounded-lg bg-white border border-dashed border-emerald-300 text-sm font-semibold text-emerald-700 cursor-grab active:cursor-grabbing"
                          >
                            <GripVertical className="w-4 h-4" />
                            Drag to move
                          </div>
                        )}
                        {content}
                      </div>
                    )}
                  </Draggable>
                );
              })}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
    </div>
  );
}