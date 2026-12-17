import React, { useState, useEffect, useMemo, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import GreenFilter from '@/components/common/GreenFilter';
import { matchesGreenFilter, seasonForCompetition } from '@/lib/greenFilters';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { 
  Plus, 
  Eye, 
  Users,
  Calendar,
  CalendarDays,
  CheckCircle,
  XCircle,
  User,
  Filter,
  Clock,
  Archive,
  Settings,
  History,
  BarChart3,
  ChevronDown,
} from 'lucide-react';
import { format, parseISO, isAfter, startOfDay } from 'date-fns';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import SelectionCard from '@/components/selection/SelectionCard';
import SelectionTableView from '@/components/selection/SelectionTableView';
import AdminAvailabilityModal from '@/components/selection/AdminAvailabilityModal';
import { useConfirm } from '@/lib/ConfirmContext';
import SelectionTour from '@/components/tour/SelectionTour';
import { getTourPausedStep, clearTourPause, dismissTour, hasTourBeenDismissed } from '@/components/tour/NewUserTour';
import SelectionColourSettings from '@/components/selection/SelectionColourSettings';
import SelectionAuditLogDialog from '@/components/selection/SelectionAuditLogDialog';
import AssignedMatchesCard from '@/components/selection/AssignedMatchesCard';
import useClubCompetitions from '@/hooks/useClubCompetitions';
import ClubSquadsDialog from '@/components/selection/ClubSquadsDialog';
import ClubFixturesPanel from '@/components/fixtures/ClubFixturesPanel';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function Selection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const clubId = searchParams.get('clubId');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('published');
  const [competitionFilter, setCompetitionFilter] = useState('all');
  const [greenFilter, setGreenFilter] = useState('all');
  const [upcomingOnly, setUpcomingOnly] = useState(false);
  const [tourStep, setTourStep] = useState(-1);
  const tourDemoCardRef = useRef(null);
  const tourDemoViewBtnRef = useRef(null);
  const tourLiveScoreBtnRef = useRef(null);
  const [adminAvailabilitySelection, setAdminAvailabilitySelection] = useState(null);
  const [auditLogOpen, setAuditLogOpen] = useState(false);
  const [squadsOpen, setSquadsOpen] = useState(false);

  // Auto-advance from step 16 → 17 after a moment (user is already on Selection)
  useEffect(() => {
    if (tourStep === 16) {
      const t = setTimeout(() => setTourStep(17), 1800);
      return () => clearTimeout(t);
    }
  }, [tourStep]);

  useEffect(() => {
    const loadUser = async () => {
      const currentUser = await base44.auth.me();
      setUser(currentUser);
      // Pick up paused tour step
      const pausedStep = getTourPausedStep();
      if (pausedStep !== null && !(await hasTourBeenDismissed(currentUser))) {
        clearTourPause();
        // Step 16 = show "click Selection nav" instruction on Selection page
        // Step 17 = show demo card
        // If we arrived here from My Bookings onContinueTour, start at step 16
        setTourStep(pausedStep);
      }
    };
    loadUser();
  }, []);

  useEffect(() => {
    if (!clubId) {
      navigate(createPageUrl('ClubSelector'));
    }
  }, [clubId, navigate]);

  const { data: membership } = useQuery({
    queryKey: ['myMembership', clubId, user?.email],
    queryFn: async () => {
      const memberships = await base44.entities.ClubMembership.filter({ 
        club_id: clubId, 
        user_email: user.email 
      });
      return memberships[0];
    },
    enabled: !!clubId && !!user?.email,
  });

  const { data: selections = [], isLoading } = useQuery({
    queryKey: ['selections', clubId],
    queryFn: () => base44.entities.TeamSelection.filter({ club_id: clubId }, '-created_date'),
    enabled: !!clubId,
  });

  const [archiveRun, setArchiveRun] = useState(false);
  const [colourSettingsOpen, setColourSettingsOpen] = useState(false);

  const { data: myAvailabilities = [] } = useQuery({
    queryKey: ['myAvailabilities', clubId, user?.email],
    queryFn: () => base44.entities.MemberAvailability.filter({ 
      club_id: clubId, 
      user_email: user.email 
    }),
    enabled: !!clubId && !!user?.email,
  });

  // Only selectors and admins need every member's answer; members load just their own
  const canViewAllAvailabilities =
    membership?.role === 'admin' || membership?.role === 'selector' || user?.role === 'admin';

  const { data: allAvailabilities = [] } = useQuery({
    queryKey: ['allAvailabilities', clubId],
    queryFn: () => base44.entities.MemberAvailability.filter({ club_id: clubId }),
    enabled: !!clubId && canViewAllAvailabilities,
  });

  const { data: club } = useQuery({
    queryKey: ['club', clubId],
    queryFn: async () => {
      const clubs = await base44.entities.Club.filter({ id: clubId });
      return clubs[0];
    },
    enabled: !!clubId,
  });

  // Selections follow their competition's green
  const { clubCompetitions, platformCompetitions } = useClubCompetitions(clubId);
  const competitions = useMemo(
    () => [...clubCompetitions, ...platformCompetitions],
    [clubCompetitions, platformCompetitions]
  );

  const { data: members = [] } = useQuery({
    queryKey: ['clubMembers', clubId],
    queryFn: () => base44.entities.ClubMembership.filter({ 
      club_id: clubId, 
      status: 'approved' 
    }),
    enabled: !!clubId,
  });

  const setAvailabilityMutation = useMutation({
    mutationFn: async ({ selectionId, isAvailable }) => {
      const existing = myAvailabilities.find(a => a.selection_id === selectionId);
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
          is_available: isAvailable
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myAvailabilities'] });
      queryClient.invalidateQueries({ queryKey: ['allAvailabilities'] });
    },
  });

  const adminSetAvailabilityMutation = useMutation({
    mutationFn: async ({ selectionId, availabilityMap, foodMap = {} }) => {
      // availabilityMap: { [email]: true | false | undefined }
      // foodMap: { [email]: 'Sandwiches' | null } — only the rows the admin changed
      const emails = [...new Set([...Object.keys(availabilityMap), ...Object.keys(foodMap)])];
      await Promise.all(emails.map(async (email) => {
        const isAvailable = availabilityMap[email];
        const hasFoodEdit = Object.prototype.hasOwnProperty.call(foodMap, email);
        const foodValue = hasFoodEdit ? (foodMap[email] || null) : undefined;
        const existing = allAvailabilities.find(a => a.selection_id === selectionId && a.user_email === email);

        if (existing) {
          const data = {};
          if (isAvailable !== undefined) {
            data.is_available = isAvailable;
            // A member who is unavailable has no supper choice
            if (isAvailable === false) data.food_choice = null;
          }
          if (hasFoodEdit && isAvailable !== false) data.food_choice = foodValue;
          if (Object.keys(data).length === 0) return null;
          return base44.entities.MemberAvailability.update(existing.id, data);
        }

        if (isAvailable === undefined && !foodValue) return null;
        return base44.entities.MemberAvailability.create({
          club_id: clubId,
          selection_id: selectionId,
          user_email: email,
          ...(isAvailable !== undefined ? { is_available: isAvailable } : {}),
          ...(foodValue ? { food_choice: foodValue } : {}),
        });
      }));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allAvailabilities'] });
      queryClient.invalidateQueries({ queryKey: ['myAvailabilities'] });
      setAdminAvailabilitySelection(null);
      toast.success('Availability updated');
    },
  });

  const deleteSelectionMutation = useMutation({
    mutationFn: async (selectionId) => {
      // Cancel any associated rink bookings first
      const sel = selections.find(s => s.id === selectionId);
      if (sel && sel.match_date && sel.selected_rinks?.length > 0 && sel.match_start_time) {
        const bookingsRes = await base44.functions.invoke('listBookings', { clubId, date: sel.match_date });
        const bookingsOnDay = bookingsRes.data.bookings || [];
        const duration = 2;
        const [startH] = sel.match_start_time.split(':').map(Number);
        const [endH] = (sel.match_end_time || sel.match_start_time).split(':').map(Number);
        const matchRinks = sel.selected_rinks.map(r => parseInt(r));
        const slotStarts = [];
        for (let h = startH; h < endH; h += duration) {
          slotStarts.push(`${String(h).padStart(2, '0')}:00`);
        }
        const toCancel = bookingsOnDay.filter(b =>
          matchRinks.includes(b.rink_number) &&
          slotStarts.includes(b.start_time) &&
          b.status !== 'cancelled'
        );
        await Promise.all(toCancel.map(b => base44.functions.invoke('updateClubData', { entity: 'Booking', action: 'update', clubId, id: b.id, data: { status: 'cancelled' } })));
      }
      return base44.functions.invoke('updateTeamSelection', { action: 'delete', clubId, selectionId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['selections'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      toast.success('Selection deleted');
    },
  });

  const isSelector = membership?.role === 'selector' || membership?.role === 'admin';
  const isAdmin = membership?.role === 'admin';
  const isSA = isSelector || user?.role === 'admin';
  const competitionColours = club?.selection_competition_colours || {};

  // Fixtures live here as a tab whenever the club has leagues enabled
  const showLeagues = club?.module_leagues !== false || club?.club_tier === 'free';
  const tabsGridClass = isSelector
    ? (showLeagues ? 'grid-cols-3 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-4')
    : (showLeagues ? 'grid-cols-3' : 'grid-cols-2');

  // Keep the open tab in the URL (?tab=fixtures) so links and refreshes land on it
  const tabParam = searchParams.get('tab');
  useEffect(() => {
    if (!tabParam) { setActiveTab('published'); return; }
    if (tabParam === 'fixtures' && !showLeagues) return;
    if (['published', 'myselections', 'fixtures', 'drafts', 'archive'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam, showLeagues]);

  const handleTabChange = (value) => {
    setActiveTab(value);
    const params = new URLSearchParams(searchParams);
    if (value === 'published') params.delete('tab');
    else params.set('tab', value);
    setSearchParams(params, { replace: true });
  };

  // Auto-archive selections where match_date has passed (run once after data loads, selectors only)
  useEffect(() => {
    if (archiveRun || !selections.length || !isSelector) return;
    const yesterday = format(new Date(Date.now() - 86400000), 'yyyy-MM-dd');
    const toArchive = selections.filter(s => !s.is_archived && s.match_date <= yesterday);
    if (toArchive.length > 0) {
      Promise.all(toArchive.map(s => base44.functions.invoke('updateTeamSelection', { action: 'update', clubId, selectionId: s.id, data: { is_archived: true } })))
        .then(() => queryClient.invalidateQueries({ queryKey: ['selections'] }));
    }
    setArchiveRun(true);
  }, [selections, isSelector, archiveRun]);

  // Check if user is a named reserve for a match (reserves are never players)
  const isUserReserveForMatch = (selection) => {
    if (!user?.email || selection.pick_reserves !== true) return false;
    if ((selection.reserves_mode || 'squad') !== 'named') return false;
    return (selection.reserves || []).some(r => r && r.email === user.email);
  };

  // Check if user is selected for a match (players + named reserves)
  const isUserSelectedForMatch = (selection) => {
    if (!user?.email) return false;
    if (selection.selections && Object.values(selection.selections).includes(user.email)) return true;
    return isUserReserveForMatch(selection);
  };

  // Filter selections based on competition type and green
  const filterByCompetition = (selectionsList) => {
    const byGreen = selectionsList.filter(s =>
      matchesGreenFilter(seasonForCompetition(s.competition, competitions), greenFilter)
    );
    if (competitionFilter === 'all') return byGreen;
    return byGreen.filter(s => s.competition === competitionFilter);
  };

  const publishedSelections = useMemo(() => 
    filterByCompetition(selections.filter(s => s.status === 'published' && !s.is_archived)),
    [selections, competitionFilter, competitions, greenFilter]
  );
  
  const draftSelections = useMemo(() => 
    filterByCompetition(selections.filter(s => s.status === 'draft' && !s.is_archived)),
    [selections, competitionFilter, competitions, greenFilter]
  );
  
  const archivedSelections = useMemo(() =>
    filterByCompetition(selections.filter(s => s.is_archived)),
    [selections, competitionFilter, competitions, greenFilter]
  );

  const mySelections = useMemo(() => {
    let list = filterByCompetition(selections.filter(s => s.status === 'published' && !s.is_archived && isUserSelectedForMatch(s)));
    if (upcomingOnly) {
      const today = startOfDay(new Date());
      list = list.filter(s => {
        try { return isAfter(parseISO(s.match_date), today) || s.match_date === format(today, 'yyyy-MM-dd'); } catch { return true; }
      });
    }
    return list;
  }, [selections, competitionFilter, competitions, greenFilter, user?.email, upcomingOnly]);

  // Get unique competition types from selections
  const competitionTypes = useMemo(() => {
    const types = [...new Set(selections.map(s => s.competition).filter(Boolean))];
    return types;
  }, [selections]);

  const getMyAvailability = (selectionId) => {
    const availability = myAvailabilities.find(a => a.selection_id === selectionId);
    return availability?.is_available;
  };

  const getAvailabilityForSelection = (selectionId) => {
    return allAvailabilities.filter(a => a.selection_id === selectionId);
  };

  const handleDeleteSelection = async (selectionId) => {
    const ok = await confirm({
      title: 'Delete this selection?',
      description: 'The team sheet is removed and any rink bookings for it are cancelled. This cannot be undone.',
      confirmLabel: 'Delete',
    });
    if (ok) deleteSelectionMutation.mutate(selectionId);
  };

  const EmptyState = ({ title, description }) => (
    <div className="text-center py-12">
      <Users className="w-12 h-12 mx-auto mb-3 text-gray-300" />
      <h3 className="text-lg font-medium text-gray-900 mb-1">{title}</h3>
      <p className="text-gray-500">{description}</p>
    </div>
  );

  if (!clubId) return null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
      <div className={`mx-auto px-4 sm:px-6 lg:px-8 py-8 ${activeTab === 'fixtures' ? 'max-w-6xl' : 'max-w-5xl'}`}>
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8"
        >
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-1">
              Team Selection
            </h1>
            <p className="text-gray-600">
              {club?.name} • View team selections and set your availability
            </p>
          </div>
          {isSA && (
            <div className="flex items-center gap-2 flex-wrap">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline">
                    <Settings className="w-4 h-4 mr-2" />
                    Admin
                    <ChevronDown className="w-4 h-4 ml-1" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setSquadsOpen(true)}>
                    <Users className="w-4 h-4 mr-2" />
                    Squads
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to={createPageUrl('SelectionReport') + `?clubId=${clubId}`}>
                      <BarChart3 className="w-4 h-4 mr-2" />
                      Selection Report
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setAuditLogOpen(true)}>
                    <History className="w-4 h-4 mr-2" />
                    Audit Log
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setColourSettingsOpen(true)}>
                    <Settings className="w-4 h-4 mr-2" />
                    Settings
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Link to={createPageUrl('SelectionEditor') + `?clubId=${clubId}`}>
                <Button className="bg-emerald-600 hover:bg-emerald-700">
                  <Plus className="w-4 h-4 mr-2" />
                  New Selection
                </Button>
              </Link>
            </div>
          )}
        </motion.div>

        <AssignedMatchesCard selections={selections} userEmail={user?.email} clubId={clubId} />

        {/* Competition Filter — not used by the Fixtures tab */}
        {activeTab !== 'fixtures' && <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="mb-4"
        >
          <div className="min-w-0 flex items-center justify-center gap-1 px-2 text-xs sm:gap-2 sm:px-3 sm:text-sm whitespace-nowrap">
            <Filter className="w-4 h-4 text-gray-500" />
            <Select value={competitionFilter} onValueChange={setCompetitionFilter}>
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Filter by competition" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Competitions</SelectItem>
                {competitionTypes.map(type => (
                  <SelectItem key={type} value={type}>{type}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <GreenFilter club={club} value={greenFilter} onChange={setGreenFilter} label="Green" />
          </div>
        </motion.div>}

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsList className={`grid w-full mb-6 h-auto gap-1 ${tabsGridClass}`}>
              <TabsTrigger value="published" className="min-w-0 gap-1 px-1.5 text-[11px] sm:gap-2 sm:px-3 sm:text-sm">
                <Eye className="w-4 h-4 hidden sm:block" />
                <span className="truncate">Published ({publishedSelections.length})</span>
              </TabsTrigger>
              <TabsTrigger value="myselections" className="min-w-0 gap-1 px-1.5 text-[11px] sm:gap-2 sm:px-3 sm:text-sm">
                <User className="w-4 h-4 hidden sm:block" />
                <span className="truncate">My Matches ({mySelections.length})</span>
              </TabsTrigger>
              {showLeagues && (
                <TabsTrigger value="fixtures" className="min-w-0 gap-1 px-1.5 text-[11px] sm:gap-2 sm:px-3 sm:text-sm">
                  <CalendarDays className="w-4 h-4 hidden sm:block" />
                  <span className="truncate">Fixtures</span>
                </TabsTrigger>
              )}
              {isSelector && (
                <TabsTrigger value="drafts" className="min-w-0 gap-1 px-1.5 text-[11px] sm:gap-2 sm:px-3 sm:text-sm">
                  <Calendar className="w-4 h-4 hidden sm:block" />
                  <span className="truncate">Drafts ({draftSelections.length})</span>
                </TabsTrigger>
              )}
              {isSelector && (
                <TabsTrigger value="archive" className="min-w-0 gap-1 px-1.5 text-[11px] sm:gap-2 sm:px-3 sm:text-sm">
                  <Archive className="w-4 h-4 hidden sm:block" />
                  <span className="truncate">Archive ({archivedSelections.length})</span>
                </TabsTrigger>
              )}
            </TabsList>

            <TabsContent value="published">
              {isLoading ? (
                <div className="space-y-4">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-32 w-full" />)}</div>
              ) : (
                <div className="space-y-4">
                  {/* Tour demo card — injected when step 17+ (overlay covers it at step 18, visible at 19/20) */}
                  {tourStep >= 17 && (
                    <div ref={tourDemoCardRef}>
                      <SelectionCard
                        selection={{
                          id: 'tour-selection',
                          competition: 'Friendly',
                          match_date: '2026-05-10',
                          match_name: 'vs Atherley Bowling Club',
                          status: 'published',
                          selections: {
                            'rink1_Lead': user?.email,
                            'rink1_2': 'alice@example.com',
                            'rink1_3': 'bob@example.com',
                            'rink1_Skip': 'charlie@example.com',
                            'rink2_Lead': 'diana@example.com',
                            'rink2_2': 'edward@example.com',
                            'rink2_3': 'fiona@example.com',
                            'rink2_Skip': 'george@example.com',
                          },
                        }}
                        isSelector={false}
                        clubId={clubId}
                        myAvailability={undefined}
                        onSetAvailability={undefined}
                        availabilities={[]}
                        members={[]}
                        viewBtnRef={tourDemoViewBtnRef}
                        onViewClick={() => setTourStep(18)}
                        liveScoreBtnRef={tourLiveScoreBtnRef}
                        onLiveScoreClick={() => setTourStep(20)}
                        competitionColours={competitionColours}
                      />
                    </div>
                  )}
                  {publishedSelections.length > 0 ? (
                    club?.alt_view_selection ? (
                      <SelectionTableView
                        selections={publishedSelections}
                        isSelector={isSelector}
                        clubId={clubId}
                        getMyAvailability={getMyAvailability}
                        onSetAvailability={(selectionId, isAvailable) =>
                          setAvailabilityMutation.mutate({ selectionId, isAvailable })
                        }
                        isSettingAvailability={setAvailabilityMutation.isPending}
                        onDelete={handleDeleteSelection}
                      />
                    ) : (
                      <>
                        {publishedSelections.map(selection => (
                          <SelectionCard
                            key={selection.id}
                            selection={selection}
                            isSelector={isSelector}
                            clubId={clubId}
                            club={club}
                            userEmail={user?.email}
                            onFoodSaved={() => {
                              queryClient.invalidateQueries({ queryKey: ['myAvailabilities'] });
                              queryClient.invalidateQueries({ queryKey: ['allAvailabilities'] });
                            }}
                            myAvailability={getMyAvailability(selection.id)}
                            onSetAvailability={(isAvailable) =>
                              setAvailabilityMutation.mutate({ selectionId: selection.id, isAvailable })
                            }
                            isSettingAvailability={setAvailabilityMutation.isPending}
                            availabilities={getAvailabilityForSelection(selection.id)}
                            members={members}
                            onDelete={handleDeleteSelection}
                            onAdminSetAvailability={isSelector ? () => setAdminAvailabilitySelection(selection) : undefined}
                            competitionColours={competitionColours}
                          />
                        ))}
                      </>
                    )
                  ) : tourStep < 17 ? (
                    <EmptyState title="No published selections" description="Team selections will appear here once published" />
                  ) : null}
                </div>
              )}
            </TabsContent>

            <TabsContent value="myselections">
              <div className="flex items-center gap-2 mb-4">
                <button
                  onClick={() => setUpcomingOnly(!upcomingOnly)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${upcomingOnly ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-600 border-gray-300 hover:border-emerald-400'}`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  Upcoming only
                </button>
              </div>
              {isLoading ? (
                <div className="space-y-4">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-32 w-full" />)}</div>
              ) : mySelections.length > 0 ? (
                club?.alt_view_selection ? (
                  <SelectionTableView
                    selections={mySelections}
                    isSelector={isSelector}
                    clubId={clubId}
                    getMyAvailability={getMyAvailability}
                    onSetAvailability={(selectionId, isAvailable) =>
                      setAvailabilityMutation.mutate({ selectionId, isAvailable })
                    }
                    isSettingAvailability={setAvailabilityMutation.isPending}
                    onDelete={handleDeleteSelection}
                    myReserveIds={mySelections.filter(s => isUserReserveForMatch(s)).map(s => s.id)}
                  />
                ) : (
                  <div className="space-y-4">
                    {mySelections.map(selection => (
                      <SelectionCard
                        key={selection.id}
                        selection={selection}
                        isSelector={isSelector}
                        clubId={clubId}
                        isReserve={isUserReserveForMatch(selection)}
                        club={club}
                        userEmail={user?.email}
                        onFoodSaved={() => {
                          queryClient.invalidateQueries({ queryKey: ['myAvailabilities'] });
                          queryClient.invalidateQueries({ queryKey: ['allAvailabilities'] });
                        }}
                        myAvailability={getMyAvailability(selection.id)}
                        onSetAvailability={(isAvailable) =>
                          setAvailabilityMutation.mutate({ selectionId: selection.id, isAvailable })
                        }
                        isSettingAvailability={setAvailabilityMutation.isPending}
                        availabilities={getAvailabilityForSelection(selection.id)}
                        members={members}
                        onDelete={handleDeleteSelection}
                        onAdminSetAvailability={isSelector ? () => setAdminAvailabilitySelection(selection) : undefined}
                        competitionColours={competitionColours}
                      />
                    ))}
                  </div>
                )
              ) : (
                <EmptyState title="No matches found" description="You haven't been selected for any matches yet" />
              )}
            </TabsContent>

            {showLeagues && (
              <TabsContent value="fixtures">
                <ClubFixturesPanel clubId={clubId} />
              </TabsContent>
            )}

            {isSelector && (
              <TabsContent value="drafts">
                {isLoading ? (
                  <div className="space-y-4">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-32 w-full" />)}</div>
                ) : draftSelections.length > 0 ? (
                  club?.alt_view_selection ? (
                    <SelectionTableView
                      selections={draftSelections}
                      isSelector={isSelector}
                      clubId={clubId}
                      getMyAvailability={() => undefined}
                      onDelete={handleDeleteSelection}
                    />
                  ) : (
                    <div className="space-y-4">
                      {draftSelections.map(selection => (
                        <SelectionCard
                          key={selection.id}
                          selection={selection}
                          isSelector={isSelector}
                          clubId={clubId}
                          onDelete={handleDeleteSelection}
                          competitionColours={competitionColours}
                        />
                      ))}
                    </div>
                  )
                ) : (
                  <EmptyState title="No draft selections" description="Create a new selection to get started" />
                )}
              </TabsContent>
            )}

            {isSelector && (
              <TabsContent value="archive">
                {isLoading ? (
                  <div className="space-y-4">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-32 w-full" />)}</div>
                ) : archivedSelections.length > 0 ? (
                  club?.alt_view_selection ? (
                    <SelectionTableView
                      selections={archivedSelections}
                      isSelector={isSelector}
                      clubId={clubId}
                      getMyAvailability={() => undefined}
                      onDelete={handleDeleteSelection}
                    />
                  ) : (
                    <div className="space-y-4">
                      {archivedSelections.map(selection => (
                        <SelectionCard
                          key={selection.id}
                          selection={selection}
                          isSelector={isSelector}
                          clubId={clubId}
                          onDelete={handleDeleteSelection}
                          competitionColours={competitionColours}
                        />
                      ))}
                    </div>
                  )
                ) : (
                  <EmptyState title="No archived selections" description="Past match selections will appear here automatically" />
                )}
              </TabsContent>
            )}
          </Tabs>
        </motion.div>
      </div>

      <ClubSquadsDialog
        open={squadsOpen}
        onOpenChange={setSquadsOpen}
        clubId={clubId}
        members={members}
      />

      {/* Colour Settings Modal */}
      <SelectionColourSettings
        open={colourSettingsOpen}
        onClose={() => setColourSettingsOpen(false)}
        clubId={clubId}
      />

      {/* Selection Audit Log */}
      <SelectionAuditLogDialog
        open={auditLogOpen}
        onOpenChange={setAuditLogOpen}
        clubId={clubId}
      />

      {/* Admin Availability Modal */}
      <AdminAvailabilityModal
        open={!!adminAvailabilitySelection}
        onClose={() => setAdminAvailabilitySelection(null)}
        selection={adminAvailabilitySelection}
        club={club}
        members={members}
        availabilities={adminAvailabilitySelection ? getAvailabilityForSelection(adminAvailabilitySelection.id) : []}
        onSave={(availabilityMap, foodMap) => adminSetAvailabilityMutation.mutate({
          selectionId: adminAvailabilitySelection.id,
          availabilityMap,
          foodMap,
        })}
        isSaving={adminSetAvailabilityMutation.isPending}
      />

      {/* Selection Tour (steps 16-20) */}
      {tourStep >= 16 && (
        <SelectionTour
          step={tourStep}
          setStep={setTourStep}
          userEmail={user?.email}
          userName={user ? (user.first_name && user.surname ? `${user.first_name} ${user.surname}` : (user.full_name || user.email)) : ''}
          onDismiss={() => setTourStep(-1)}
          onComplete={() => setTourStep(-1)}
          demoCardRef={tourDemoCardRef}
          demoViewBtnRef={tourDemoViewBtnRef}
          liveScoreBtnRef={tourLiveScoreBtnRef}
        />
      )}
    </div>
  );
}