import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Calendar, Trophy, User, Users, CheckCircle, XCircle, Printer, MapPin } from 'lucide-react';
import { buildTeamSheetData, printTeamSheet } from '@/lib/teamSheetTemplates';
import PlayerAccoladeHover from '@/components/accolades/PlayerAccoladeHover';
import FoodChoiceSelect, { FoodChoiceBadge } from '@/components/selection/FoodChoiceSelect';
import { format, parseISO } from 'date-fns';
import { toast } from 'sonner';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import useClubCompetitions from '@/hooks/useClubCompetitions';

const RINK_POSITIONS = ['Lead', '2', '3', 'Skip'];
const RINKS = [
  { number: 1, tag: 'Home' },
  { number: 2, tag: 'Home' },
  { number: 3, tag: 'Away' },
  { number: 4, tag: 'Away' },
];

const TOP_CLUB_OUTDOOR_EVENTS = [
  { id: 'two_wood_singles', name: '2 Wood Singles', positions: ['Player'] },
  { id: 'four_wood_singles', name: '4 Wood Singles', positions: ['Player'] },
  { id: 'pairs', name: 'Pairs', positions: ['Lead', 'Skip'] },
  { id: 'triple', name: 'Triples', positions: ['Lead', '2', 'Skip'] },
  { id: 'fours', name: 'Fours', positions: ['Lead', '2', '3', 'Skip'] },
];

const TOP_CLUB_EVENTS = [
  { id: 'mens_two_wood', name: "Men's Two Wood", positions: ['Player'] },
  { id: 'ladies_two_wood', name: "Ladies' Two Wood", positions: ['Player'] },
  { id: 'pairs', name: 'Pairs', positions: ['Lead', 'Skip'] },
  { id: 'triple', name: 'Triples', positions: ['Lead', '2', 'Skip'] },
  { id: 'fours', name: 'Fours', positions: ['Lead', '2', '3', 'Skip'] },
];

const competitionColors = {
  'Bramley': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'Wessex League': 'bg-blue-100 text-blue-800 border-blue-200',
  'Denny': 'bg-purple-100 text-purple-800 border-purple-200',
  'Top Club': 'bg-amber-100 text-amber-800 border-amber-200',
};

export default function SelectionView() {
  const [searchParams] = useSearchParams();
  const clubId = searchParams.get('clubId');
  const selectionId = searchParams.get('selectionId');
  const navigate = useNavigate();
  const [user, setUser] = React.useState(null);
  const queryClient = useQueryClient();

  React.useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  useEffect(() => {
    if (!clubId || !selectionId) {
      navigate(createPageUrl('ClubSelector'));
    }
  }, [clubId, selectionId, navigate]);

  const { data: selection, isLoading } = useQuery({
    queryKey: ['selection', selectionId],
    queryFn: async () => {
      const selections = await base44.entities.TeamSelection.filter({ id: selectionId });
      return selections[0];
    },
    enabled: !!selectionId,
  });

  const { data: members = [] } = useQuery({
    queryKey: ['clubMembers', clubId],
    queryFn: () => base44.entities.ClubMembership.filter({ 
      club_id: clubId, 
      status: 'approved' 
    }),
    enabled: !!clubId,
  });

  const { data: availabilities = [], refetch: refetchAvailabilities } = useQuery({
    queryKey: ['selectionAvailabilities', selectionId],
    queryFn: () => base44.entities.MemberAvailability.filter({ selection_id: selectionId }),
    enabled: !!selectionId,
  });

  const availabilityMutation = useMutation({
    mutationFn: async (isAvailable) => {
      const existing = availabilities.find(a => a.user_email === user?.email);
      if (existing) {
        return base44.entities.MemberAvailability.update(existing.id, {
          is_available: isAvailable,
          ...(isAvailable === false ? { food_choice: null } : {}),
        });
      } else {
        return base44.entities.MemberAvailability.create({
          club_id: clubId,
          selection_id: selectionId,
          user_email: user.email,
          is_available: isAvailable,
        });
      }
    },
    onSuccess: (_, isAvailable) => {
      queryClient.invalidateQueries({ queryKey: ['selectionAvailabilities', selectionId] });
      toast.success(isAvailable ? 'Marked as available' : 'Marked as unavailable');
    },
  });

  const { data: club } = useQuery({
    queryKey: ['club', clubId],
    queryFn: async () => {
      const clubs = await base44.entities.Club.filter({ id: clubId });
      return clubs[0];
    },
    enabled: !!clubId,
  });

  const { clubCompetitions, platformCompetitions } = useClubCompetitions(clubId);
  const allCompetitions = [...clubCompetitions, ...platformCompetitions];

  const { data: accoladeList = [] } = useQuery({
    queryKey: ['clubAccolades', clubId],
    queryFn: () => base44.entities.ClubAccolade.filter({ club_id: clubId }),
    enabled: !!clubId && !!club?.module_accolades,
  });

  const { data: accoladeAssignments = [] } = useQuery({
    queryKey: ['clubAccoladeAssignments', clubId],
    queryFn: () => base44.entities.ClubAccoladeAssignment.filter({ club_id: clubId }),
    enabled: !!clubId && !!club?.module_accolades,
  });

  const handlePrint = async () => {
    if (!selection) return;
    const data = buildTeamSheetData({ club, selection, members, allCompetitions });
    await printTeamSheet(data, club);
  };

  const selectionNames = selection?.selection_names || {};
  const getMemberName = (email, positionKey) => {
    if (!email) return 'TBD';
    if (positionKey && selectionNames[positionKey]) return selectionNames[positionKey];
    const member = members.find(m => m.user_email === email);
    return member?.user_name || email;
  };

  const isCaptain = (email) => {
    if (!email || !selection) return false;
    return email === selection.home_captain_email || email === selection.away_captain_email;
  };

  const getAvailability = (email) => {
    if (!email) return null;
    const availability = availabilities.find(a => a.user_email === email);
    return availability?.is_available;
  };

  // Supper food is only shown for Friendly matches with the club feature enabled
  const getFoodChoice = (email) => {
    if (!email) return null;
    if (!club?.supper_food_enabled || selection?.competition !== 'Friendly') return null;
    return availabilities.find(a => a.user_email === email)?.food_choice || null;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 p-8">
        <Skeleton className="h-12 w-64 mb-4" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!selection) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Selection not found</p>
      </div>
    );
  }

  const isTopClub = selection.competition === 'Top Club';
  // Detect if outdoor selection was saved with named event keys or old rink-based keys
  const isTopClubOutdoor = selection.competition === 'Top Club (Outdoor)' &&
    Object.keys(selection.selections || {}).some(k => !k.startsWith('rink'));
  const isFantastic5s = selection.competition === 'Fantastic 5s';
  const selections = selection.selections || {};

  // Reserves — stored in their own fields, never players
  const reserveList = selection.pick_reserves && selection.reserves_mode === 'named'
    ? (selection.reserves || []).filter(r => r && r.email).sort((a, b) => (a.slot || 0) - (b.slot || 0))
    : [];
  const reserveEmails = reserveList.map(r => r.email);

  const activeComp = allCompetitions.find(c => c.name === selection?.competition);
  // Use competition entity as source of truth when available, fall back to selection fields
  const homeRinksCount = activeComp ? activeComp.home_rinks : (selection?.home_rinks || 2);
  const awayRinksCount = isTopClub ? 0 : (activeComp ? (activeComp.away_rinks || 0) : 0);
  const playersPerRink = selection.competition === 'Friendly'
    ? (selection.friendly_players_per_rink || 4)
    : (activeComp?.players_per_rink || 4);
  const dynamicRinks = [
    ...Array.from({ length: homeRinksCount }, (_, i) => ({ number: i + 1, tag: 'Home' })),
    ...Array.from({ length: awayRinksCount }, (_, i) => ({ number: homeRinksCount + i + 1, tag: 'Away' })),
  ];
  const rinkPositions = ['Lead', '2', '3', 'Skip', '5', '6'].slice(0, playersPerRink);

  const FANTASTIC5S_RINKS = [
    { number: 1, label: 'Singles',  positions: ['Player'] },
    { number: 2, label: 'Fours',    positions: ['Lead', '2', '3', 'Skip'] },
    { number: 3, label: 'Pairs',    positions: ['Lead', 'Skip'] },
    { number: 4, label: 'Triples',  positions: ['Lead', '2', 'Skip'] },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <Link 
            to={createPageUrl('Selection') + `?clubId=${clubId}`}
            className="inline-flex items-center text-gray-600 hover:text-gray-900 mb-4"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Selections
          </Link>
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              {club?.logo_url && (
                <img src={club.logo_url} alt={club.name} className="h-14 object-contain mb-3" />
              )}
              <div className="flex items-center gap-3 mb-2">
                <Badge className={`border text-base px-3 py-1 ${competitionColors[selection.competition]}`}>
                  <Trophy className="w-4 h-4 mr-2" />
                  {selection.competition}
                </Badge>
                {selection.status === 'draft' && (
                  <Badge variant="secondary">Draft</Badge>
                )}
              </div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2 flex-wrap">
                {selection.match_name || 'Team Selection'}
                {(isFantastic5s || selection.competition === 'Top Club (Outdoor)') && selection.friendly_location && (
                  <Badge variant="outline" className={selection.friendly_location === 'Home' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-orange-50 text-orange-700 border-orange-200'}>
                    {selection.friendly_location === 'Home' ? 'HOME' : 'AWAY'}
                  </Badge>
                )}
              </h1>
              <p className="text-gray-600 flex items-center gap-2 mt-1">
                <Calendar className="w-4 h-4" />
                {format(parseISO(selection.match_date), 'EEEE, d MMMM yyyy')}
                {selection.match_start_time && (
                  <span className="text-gray-500">• {selection.match_start_time}</span>
                )}
              </p>
              {selection.show_venue_address === true && selection.venue_address && (
                <div className="mt-2 flex items-start gap-2 text-sm text-gray-600">
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>
                    <span className="block text-xs font-semibold uppercase tracking-wide text-gray-400">
                      {selection.venue_location === 'away' ? 'Away venue' : 'Home venue'}
                    </span>
                    <span className="whitespace-pre-line">{selection.venue_address}</span>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selection.venue_address)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 hover:underline inline-block mt-0.5"
                    >
                      Directions
                    </a>
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              {(() => {
                const allEmails = [...Object.values(selection.selections || {}).filter(Boolean), ...reserveEmails];
                const isSelected = user && allEmails.includes(user.email);
                if (!isSelected) return null;
                const myAvailability = availabilities.find(a => a.user_email === user.email);
                const isPending = availabilityMutation.isPending;
                return (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant={myAvailability?.is_available === true ? 'default' : 'outline'}
                      className={myAvailability?.is_available === true ? 'bg-emerald-600 hover:bg-emerald-700' : ''}
                      disabled={isPending}
                      onClick={() => availabilityMutation.mutate(true)}
                    >
                      <CheckCircle className="w-4 h-4 mr-1" />
                      Available
                    </Button>
                    <Button
                      size="sm"
                      variant={myAvailability?.is_available === false ? 'destructive' : 'outline'}
                      disabled={isPending}
                      onClick={() => availabilityMutation.mutate(false)}
                    >
                      <XCircle className="w-4 h-4 mr-1" />
                      Unavailable
                    </Button>
                    <FoodChoiceSelect
                      club={club}
                      selection={selection}
                      email={user.email}
                      availability={myAvailability}
                      onSaved={refetchAvailabilities}
                    />
                  </div>
                );
              })()}
              <Button variant="outline" onClick={handlePrint}>
                <Printer className="w-4 h-4 mr-2" />
                Print
              </Button>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <div className="print-content">
          {isFantastic5s ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {FANTASTIC5S_RINKS.map(rink => (
                <Card key={rink.number}>
                  <CardHeader className="bg-emerald-50 py-3">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Users className="w-5 h-5 text-emerald-600" />
                      Rink {rink.number}
                      <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">{rink.label}</Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-4">
                    <div className="space-y-2">
                      {rink.positions.map(position => {
                        const positionKey = `rink${rink.number}_${position}`;
                        const memberEmail = selections[positionKey];
                        return (
                          <div key={position} className="flex items-center justify-between py-2 border-b last:border-0">
                            <span className="text-sm font-medium text-gray-500 w-12">{position}</span>
                            <span className="font-medium flex items-center gap-2">
                              {getAvailability(memberEmail) === true ? (
                                <CheckCircle className="w-4 h-4 text-emerald-600" />
                              ) : getAvailability(memberEmail) === false ? (
                                <XCircle className="w-4 h-4 text-red-500" />
                              ) : (
                                <User className="w-4 h-4 text-gray-400" />
                              )}
                              <PlayerAccoladeHover email={memberEmail} accolades={accoladeList} assignments={accoladeAssignments}>
                                {getMemberName(memberEmail, positionKey)}
                              </PlayerAccoladeHover>
                              {isCaptain(memberEmail) && (
                                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-100 text-amber-700 text-xs font-bold" title="Captain">C</span>
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : isTopClubOutdoor ? (
            <div className="space-y-4">
              {TOP_CLUB_OUTDOOR_EVENTS.map(event => (
                <Card key={event.id}>
                  <CardHeader className="bg-indigo-50 py-3">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-indigo-600" />
                      {event.name}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap gap-4">
                      {event.positions.map(position => {
                        const positionKey = `${event.id}_${position}`;
                        const memberEmail = selections[positionKey];
                        return (
                          <div key={position} className="flex items-center gap-2 bg-gray-50 rounded-lg px-4 py-2">
                            <span className="text-sm font-medium text-gray-500">{position}:</span>
                            <span className="font-medium flex items-center gap-1">
                              {getAvailability(memberEmail) === true ? (
                                <CheckCircle className="w-4 h-4 text-emerald-600" />
                              ) : getAvailability(memberEmail) === false ? (
                                <XCircle className="w-4 h-4 text-red-500" />
                              ) : (
                                <User className="w-4 h-4 text-gray-400" />
                              )}
                              {getMemberName(memberEmail, positionKey)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : isTopClub ? (
            <div className="space-y-4">
              {TOP_CLUB_EVENTS.map(event => (
                <Card key={event.id}>
                  <CardHeader className="bg-indigo-50 py-3">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-indigo-600" />
                      {event.name}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap gap-4">
                      {event.positions.map(position => {
                        const positionKey = `${event.id}_${position}`;
                        const memberEmail = selections[positionKey];
                        return (
                          <div key={position} className="flex items-center gap-2 bg-gray-50 rounded-lg px-4 py-2">
                            <span className="text-sm font-medium text-gray-500">{position}:</span>
                            <span className="font-medium flex items-center gap-1">
                              {getAvailability(memberEmail) === true ? (
                                <CheckCircle className="w-4 h-4 text-emerald-600" />
                              ) : getAvailability(memberEmail) === false ? (
                                <XCircle className="w-4 h-4 text-red-500" />
                              ) : (
                                <User className="w-4 h-4 text-gray-400" />
                              )}
                              {getMemberName(memberEmail, positionKey)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {dynamicRinks.map(rink => (
                <Card key={rink.number}>
                  <CardHeader className="bg-emerald-50 py-3">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Users className="w-5 h-5 text-emerald-600" />
                      Rink {rink.number}
                      <Badge variant="outline" className={rink.tag === 'Home' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-orange-50 text-orange-700 border-orange-200'}>
                        {rink.tag}
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-4">
                    <div className="space-y-2">
                      {rinkPositions.map(position => {
                        const positionKey = `rink${rink.number}_${position}`;
                        const memberEmail = selections[positionKey];
                        return (
                        <div key={position} className="flex items-center justify-between py-2 border-b last:border-0">
                            <span className="text-sm font-medium text-gray-500 w-12">{position}</span>
                            <span className="font-medium flex items-center gap-2">
                              {getAvailability(memberEmail) === true ? (
                                <CheckCircle className="w-4 h-4 text-emerald-600" />
                              ) : getAvailability(memberEmail) === false ? (
                                <XCircle className="w-4 h-4 text-red-500" />
                              ) : (
                                <User className="w-4 h-4 text-gray-400" />
                              )}
                              <PlayerAccoladeHover email={memberEmail} accolades={accoladeList} assignments={accoladeAssignments}>
                                  {getMemberName(memberEmail, positionKey)}
                                </PlayerAccoladeHover>
                                  {isCaptain(memberEmail) && (
                                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-100 text-amber-700 text-xs font-bold" title="Captain">C</span>
                              )}
                              <FoodChoiceBadge choice={getFoodChoice(memberEmail)} />
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Reserves card — inside print-content so it prints with the page */}
          {selection.pick_reserves && (
            <Card className="mt-4">
              <CardHeader className="bg-emerald-50 py-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Users className="w-5 h-5 text-emerald-600" />
                  Reserves
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                {selection.reserves_mode === 'named' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {reserveList.map((r) => (
                      <div key={r.slot} className="flex items-center justify-between py-2 border-b last:border-0">
                        <span className="font-medium flex items-center gap-2">
                          {getAvailability(r.email) === true ? (
                            <CheckCircle className="w-4 h-4 text-emerald-600" />
                          ) : getAvailability(r.email) === false ? (
                            <XCircle className="w-4 h-4 text-red-500" />
                          ) : (
                            <User className="w-4 h-4 text-gray-400" />
                          )}
                          <PlayerAccoladeHover email={r.email} accolades={accoladeList} assignments={accoladeAssignments}>
                            {getMemberName(r.email, `reserve_${r.slot}`)}
                          </PlayerAccoladeHover>
                          <FoodChoiceBadge choice={getFoodChoice(r.email)} />
                        </span>
                        <Badge variant="outline" className={r.type === 'away' ? 'bg-orange-50 text-orange-700 border-orange-200' : 'bg-blue-50 text-blue-700 border-blue-200'}>
                          {r.type === 'away' ? 'Away reserve' : 'Home reserve'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-600">Reserves from squad</p>
                )}
              </CardContent>
            </Card>
          )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}