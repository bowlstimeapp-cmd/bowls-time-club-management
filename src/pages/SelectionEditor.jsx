import React, { useState, useEffect, useMemo, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue } from
"@/components/ui/select";
import {
  Save,
  Send,
  ArrowLeft,
  Loader2,
  ShieldAlert,
  Home,
  CalendarPlus,
  Users } from
'lucide-react';
import ScorecardButton from '@/components/selection/ScorecardButton';
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import OpponentClubInput from '@/components/selection/OpponentClubInput';
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { format } from 'date-fns';
import { filterOutSocialMembers, normaliseMembershipTypes } from '@/lib/membershipUtils';
import RinkSelectionGrid from '@/components/selection/RinkSelectionGrid';
import TopClubSelectionGrid from '@/components/selection/TopClubSelectionGrid';
import TopClubOutdoorSelectionGrid from '@/components/selection/TopClubOutdoorSelectionGrid';
import Fantastic5sSelectionGrid from '@/components/selection/Fantastic5sSelectionGrid';
import InfoTooltip from '@/components/InfoTooltip';
import RinkClashModal from '@/components/booking/RinkClashModal';
import SelectionBookingStatus from '@/components/selection/SelectionBookingStatus';
import GreenSelector from '@/components/booking/GreenSelector';
import { getRinkConfig, getGreenTypes, isDualGreens, getBookingGreen } from '@/lib/rinkConfig';

import MemberSearchSelect from '@/components/member/MemberSearchSelect';
import SmsNotificationControl from '@/components/selection/SmsNotificationControl';
import RepublishNotifyModal from '@/components/selection/RepublishNotifyModal';
import sendSelectionPush from '@/components/selection/sendSelectionPush';
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import ReservesEditor from '@/components/selection/ReservesEditor';
import ElevatedAccessEditor from '@/components/selection/ElevatedAccessEditor';
import { hasElevatedSelectorAccess } from '@/lib/selectionAccess';
import useClubCompetitions from '@/hooks/useClubCompetitions';
import useClubSquads from '@/hooks/useClubSquads';
import { FixtureAvailabilityProvider } from '@/components/selection/FixtureAvailabilityContext';
import {
  sendSelectionEmails as sendSelectionEmailsFor,
} from '@/components/selection/selectionNotifications';

const APP_BASE_URL = window.location.origin;



export default function SelectionEditor() {
  const [searchParams] = useSearchParams();
  const clubId = searchParams.get('clubId');
  const selectionId = searchParams.get('selectionId');
  // Set when the selection is opened to pick a team for a specific club fixture
  const fixtureId = searchParams.get('fixtureId');
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [user, setUser] = useState(null);
  const [competition, setCompetition] = useState('');
  const [matchDate, setMatchDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [matchName, setMatchName] = useState('');
  const [selections, setSelections] = useState({});
  const [selectionNames, setSelectionNames] = useState({});
  const [originalSelections, setOriginalSelections] = useState({});
  const [homeRinks, setHomeRinks] = useState(2);
  const [selectedRinks, setSelectedRinks] = useState([]);
  // Which green the match rinks are booked on (dual-green clubs only)
  const [rinkGreen, setRinkGreen] = useState(null);
  // Friendly-specific state
  const [friendlyLocation, setFriendlyLocation] = useState('');
  const [friendlyNumRinks, setFriendlyNumRinks] = useState(2);
  // Fantastic 5s venue
  const [fantastic5sVenue, setFantastic5sVenue] = useState('');
  const [friendlyPlayersPerRink, setFriendlyPlayersPerRink] = useState(4);
  const [matchStartTime, setMatchStartTime] = useState('10:00');
  const [matchEndTime, setMatchEndTime] = useState('14:00');
  const [homeCaptainEmail, setHomeCaptainEmail] = useState('');
  const [awayCaptainEmail, setAwayCaptainEmail] = useState('');
  // Squad picked for this team (filters the player and reserve dropdowns)
  const [squadId, setSquadId] = useState('');
  const [notifySquadMembers, setNotifySquadMembers] = useState(false);
  const [clashModalOpen, setClashModalOpen] = useState(false);
  const [clashData, setClashData] = useState({ clashes: [], nonClashingBookings: [] });
  const [isBookingRinks, setIsBookingRinks] = useState(false);
  const [bookingFeedback, setBookingFeedback] = useState(null);
  const [sendSmsNotification, setSendSmsNotification] = useState(false);
  const [republishModalOpen, setRepublishModalOpen] = useState(false);
  const [showRinksOnScorecards, setShowRinksOnScorecards] = useState(true);
  // Reserves state — stored in their own fields, never inside `selections`
  const [pickReserves, setPickReserves] = useState(false);
  const [reservesMode, setReservesMode] = useState('squad');
  const [reserves, setReserves] = useState([]);
  const [originalReserves, setOriginalReserves] = useState([]);
  // Opponent club + venue address state
  // Per-selection, time-bound access (never a club role change)
  const [additionalSelectors, setAdditionalSelectors] = useState([]);
  const [additionalScorers, setAdditionalScorers] = useState([]);
  const [savingAccess, setSavingAccess] = useState(false);
  const [opponentName, setOpponentName] = useState('');
  const [opponentClub, setOpponentClub] = useState(null);
  const [showVenueAddress, setShowVenueAddress] = useState(false);
  const [venueLocation, setVenueLocation] = useState('home');
  const [venueAddress, setVenueAddress] = useState('');
  const lastAutoFillRef = useRef('');
  const venueAddressRef = useRef('');
  // Id of the club fixture this selection belongs to (set when picked from Fixtures)
  const [linkedFixtureId, setLinkedFixtureId] = useState(null);
  // When a fixture has sign-ups, restrict the team dropdowns to those members unless the selector opts out
  const [showAllMembers, setShowAllMembers] = useState(false);
  const fixturePrefilledRef = useRef(false);

  useEffect(() => {
    const loadUser = async () => {
      const currentUser = await base44.auth.me();
      setUser(currentUser);
    };
    loadUser();
  }, []);

  useEffect(() => {
    if (!clubId) {
      navigate(createPageUrl('ClubSelector'));
    }
  }, [clubId, navigate]);

  const { data: membership, isLoading: membershipLoading } = useQuery({
    queryKey: ['myMembership', clubId, user?.email],
    queryFn: async () => {
      const memberships = await base44.entities.ClubMembership.filter({
        club_id: clubId,
        user_email: user.email
      });
      return memberships[0];
    },
    enabled: !!clubId && !!user?.email
  });

  const { data: existingSelection, isLoading: selectionLoading } = useQuery({
    queryKey: ['selection', selectionId],
    queryFn: async () => {
      const selections = await base44.entities.TeamSelection.filter({ id: selectionId });
      return selections[0];
    },
    enabled: !!selectionId
  });

  useEffect(() => {
    if (existingSelection) {
      setCompetition(existingSelection.competition);
      setMatchDate(existingSelection.match_date);
      setMatchName(existingSelection.match_name || existingSelection.opponent || '');
      setSelections(existingSelection.selections || {});
      setSelectionNames(existingSelection.selection_names || {});
      setOriginalSelections(existingSelection.selections || {});
      setHomeRinks(existingSelection.home_rinks || 2);
      setSelectedRinks((existingSelection.selected_rinks || []).map(Number));
      setMatchStartTime(existingSelection.match_start_time || '10:00');
      setMatchEndTime(existingSelection.match_end_time || '14:00');
      setHomeCaptainEmail(existingSelection.home_captain_email || '');
      setAwayCaptainEmail(existingSelection.away_captain_email || '');
      setShowRinksOnScorecards(existingSelection.show_rinks_on_scorecards !== false);
      setPickReserves(existingSelection.pick_reserves === true);
      setReservesMode(existingSelection.reserves_mode === 'named' ? 'named' : 'squad');
      const loadedReserves = (existingSelection.reserves || []).filter((r) => r && r.email);
      setReserves(loadedReserves);
      setOriginalReserves(loadedReserves);
      setOpponentName(existingSelection.opponent || '');
      setLinkedFixtureId(existingSelection.fixture_id || null);
      setShowVenueAddress(existingSelection.show_venue_address === true);
      setVenueLocation(existingSelection.venue_location === 'away' ? 'away' : 'home');
      setVenueAddress(existingSelection.venue_address || '');
      setAdditionalSelectors((existingSelection.additional_selectors || []).filter((p) => p && p.email));
      setAdditionalScorers((existingSelection.additional_live_scorers || []).filter((p) => p && p.email));
      setSquadId(existingSelection.squad_id || '');
      setNotifySquadMembers(existingSelection.notify_squad_members === true);
      lastAutoFillRef.current = '';
      if (existingSelection.competition === 'Friendly') {
        setFriendlyLocation(existingSelection.friendly_location || '');
        setFriendlyNumRinks(existingSelection.friendly_num_rinks || 2);
        setFriendlyPlayersPerRink(existingSelection.friendly_players_per_rink || 4);
      }
      if (existingSelection.competition === 'Fantastic 5s' || existingSelection.competition === 'Top Club' || existingSelection.competition === 'Top Club (Outdoor)') {
        setFantastic5sVenue(existingSelection.friendly_location || '');
        if (existingSelection.competition === 'Top Club' || existingSelection.competition === 'Top Club (Outdoor)') {
          setHomeRinks(5);
        }
      }
    }
  }, [existingSelection]);

  const { data: club } = useQuery({
    queryKey: ['club', clubId],
    queryFn: async () => {
      const clubs = await base44.entities.Club.filter({ id: clubId });
      return clubs[0];
    },
    enabled: !!clubId
  });

  // Keep a ref of the address for the auto-fill guard below
  useEffect(() => {
    venueAddressRef.current = venueAddress;
  }, [venueAddress]);

  // Auto-fill the venue address from the club (home) or the picked opponent
  // club (away) — only when the field is empty or still holds the previous
  // auto-filled value, so text the user typed is never overwritten.
  useEffect(() => {
    if (!showVenueAddress) return;
    const auto = venueLocation === 'home'
      ? (club?.venue_address || '')
      : (opponentClub
        ? [opponentClub.address, opponentClub.town, opponentClub.county, opponentClub.postcode]
            .filter(Boolean).join(', ')
        : '');
    if (!auto) return;
    const current = venueAddressRef.current;
    if (!current.trim() || current === lastAutoFillRef.current) {
      setVenueAddress(auto);
      lastAutoFillRef.current = auto;
    }
  }, [showVenueAddress, venueLocation, club, opponentClub]);

  const { data: members = [] } = useQuery({
    queryKey: ['clubMembers', clubId],
    queryFn: () => base44.entities.ClubMembership.filter({
      club_id: clubId,
      status: 'approved'
    }),
    enabled: !!clubId
  });

  const { squads = [] } = useClubSquads(clubId);

  const { clubCompetitions, platformCompetitions } = useClubCompetitions(clubId);

  const { data: competitionInterests = [] } = useQuery({
    queryKey: ['competitionInterests', clubId],
    queryFn: () => base44.entities.CompetitionInterest.filter({ club_id: clubId }),
    enabled: !!clubId
  });

  const allCompetitions = [...platformCompetitions, ...clubCompetitions];

  // Filter competitions by club's season (indoor/outdoor) — dual-green clubs run both
  const competitions = allCompetitions.filter((comp) => isDualGreens(club) || comp.season === club?.season);

  // Rink booking green: dual-green clubs pick a green, single-green clubs use their own
  const availableRinkGreens = getGreenTypes(club);
  const activeRinkGreen = availableRinkGreens.includes(rinkGreen) ? rinkGreen : availableRinkGreens[0];
  const activeRinkConfig = getRinkConfig(club, activeRinkGreen);
  const activeRinkCount = activeRinkConfig.rink_count || 6;

  // Opened from a fixture (?fixtureId=) — pre-fill the match from it
  // Also loaded for an existing selection so its fixture's gender applies
  const linkedFixtureLookupId = fixtureId || existingSelection?.fixture_id || null;
  const { data: linkedFixture } = useQuery({
    queryKey: ['clubFixture', linkedFixtureLookupId],
    queryFn: async () => {
      const fixtures = await base44.entities.ClubFixture.filter({ id: linkedFixtureLookupId });
      return fixtures[0];
    },
    enabled: !!linkedFixtureLookupId
  });

  useEffect(() => {
    if (!linkedFixture || selectionId || fixturePrefilledRef.current) return;
    fixturePrefilledRef.current = true;
    setLinkedFixtureId(linkedFixture.id);
    setMatchDate(linkedFixture.date);
    setMatchStartTime(linkedFixture.time || '10:00');
    setMatchEndTime(linkedFixture.finish_time || '14:00');
    setMatchName(linkedFixture.opponent || '');
    setOpponentName(linkedFixture.opponent || '');
    const comp = allCompetitions.find((c) => c.id === linkedFixture.competition_id);
    if (comp) handleCompetitionChange(comp.name);
  }, [linkedFixture, selectionId, allCompetitions]);

  // Members who marked themselves available for the linked fixture — gold star
  const { data: linkedFixtureInterests } = useQuery({
    queryKey: ['fixtureInterests', clubId, linkedFixtureId],
    queryFn: async () => {
      const res = await base44.functions.invoke('getFixtureInterests', {
        club_id: clubId,
        fixture_ids: [linkedFixtureId]
      });
      return res.data;
    },
    enabled: !!clubId && !!linkedFixtureId
  });


  const { data: existingBookings = [] } = useQuery({
    queryKey: ['bookings', clubId, matchDate],
    queryFn: async () => {
      const res = await base44.functions.invoke('listBookings', { clubId, date: matchDate });
      return res.data.bookings || [];
    },
    enabled: !!clubId && !!matchDate
  });

  const createBookingMutation = useMutation({
    mutationFn: async (data) => {
      const response = await base44.functions.invoke('createBooking', { ...data, clubId, selection_id: selectionId });
      if (!response.data?.success || !response.data?.booking?.id) {
        throw new Error(response.data?.error || 'The booking was not saved. Please try again.');
      }
      return response.data.booking;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
    }
  });

  const { data: unavailabilities = [] } = useQuery({
    queryKey: ['allUnavailabilities'],
    queryFn: () => base44.entities.UserUnavailability.list()
  });

  const { data: existingAvailabilities = [] } = useQuery({
    queryKey: ['selectionAvailabilities', selectionId],
    queryFn: () => base44.entities.MemberAvailability.filter({ selection_id: selectionId }),
    enabled: !!selectionId
  });

  const deleteAvailabilityMutation = useMutation({
    mutationFn: (id) => base44.entities.MemberAvailability.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['selectionAvailabilities'] });
    }
  });

  const isSelector = membership?.role === 'selector' || membership?.role === 'admin';
  // Given selector access to THIS selection only — never a club-wide role
  const isElevatedSelector = !isSelector && hasElevatedSelectorAccess(existingSelection, user?.email);
  const canEditSelection = isSelector || isElevatedSelector;

  const createMutation = useMutation({
    mutationFn: (data) => base44.functions.invoke('updateTeamSelection', { action: 'create', clubId, data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['selections'] });
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.functions.invoke('updateTeamSelection', { action: 'update', clubId, selectionId: id, data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['selections'] });
      queryClient.invalidateQueries({ queryKey: ['selection', selectionId] });
    }
  });

  const generateTimeSlots = () => {
    if (!club) return [];
    const config = getRinkConfig(club, activeRinkGreen);
    const slots = [];
    const [openHour] = (config.opening_time || '10:00').split(':').map(Number);
    const [closeHour] = (config.closing_time || '21:00').split(':').map(Number);
    const duration = config.session_duration || 2;

    for (let hour = openHour; hour + duration <= closeHour; hour += duration) {
      slots.push(`${String(hour).padStart(2, '0')}:00`);
    }
    return slots;
  };

  // Notification helpers live in @/components/selection/selectionNotifications
  const smsContext = () => ({
    club,
    clubId,
    user,
    competition,
    matchDate,
    matchName,
    matchStartTime,
    matchEndTime,
    selections,
    members,
    selectionNames,
    sendSmsEnabled: sendSmsNotification && club?.module_sms_notifications && club?.sms_member_notifications,
  });

  const sendSelectionEmails = (savedSelectionId, reserveEntries = [], onlyEmails = null) => sendSelectionEmailsFor(smsContext(), savedSelectionId, reserveEntries, onlyEmails);

  const handleSave = async (publish = false, isRepublish = false, notifyMode = 'changed') => {
    if (!competition) {
      toast.error('Please select a match type');
      return;
    }

    const reserveEntries = pickReserves && reservesMode === 'named' ? reserves.filter((r) => r && r.email) : [];

    if (publish && pickReserves && reservesMode === 'named' && reserveEntries.length === 0) {
      toast.error('Select at least one reserve before publishing');
      return;
    }

    // Non-blocking warning — the save still goes ahead
    if (showVenueAddress && !(venueAddress || '').trim()) {
      toast.warning("Venue address is empty and won't show");
    }

    const data = {
      club_id: clubId,
      competition,
      match_date: matchDate,
      match_name: matchName,
      opponent: opponentName || null,
      fixture_id: linkedFixtureId || null,
      show_venue_address: showVenueAddress,
      venue_location: venueLocation,
      venue_address: venueAddress || null,
      selections,
      selection_names: selectionNames,
      home_rinks: competition === 'Friendly' ? friendlyNumRinks : homeRinks,
      selected_rinks: selectedRinks.map((r) => String(r)),
      match_start_time: matchStartTime,
      match_end_time: matchEndTime,
      status: publish ? 'published' : 'draft',
      selector_email: user.email,
      squad_id: squadId || null,
      notify_squad_members: !!(squadId && notifySquadMembers),
      show_rinks_on_scorecards: showRinksOnScorecards,
      pick_reserves: pickReserves,
      reserves_mode: pickReserves ? reservesMode : 'squad',
      reserves: pickReserves ? reserveEntries : [],
      home_captain_email: homeCaptainEmail || null,
      away_captain_email: awayCaptainEmail || null,
      // Only sent on create — an existing selection's access lists are managed
      // through set_elevated_access and must never be overwritten by a save
      ...(selectionId ? {} : {
        additional_selectors: additionalSelectors.map((p) => p.email),
        additional_live_scorers: additionalScorers.map((p) => p.email),
      }),
      ...(competition === 'Friendly' ? {
        friendly_location: friendlyLocation,
        friendly_num_rinks: friendlyNumRinks,
        friendly_players_per_rink: friendlyPlayersPerRink
      } : {}),
      ...(competition === 'Fantastic 5s' || competition === 'Top Club' || competition === 'Top Club (Outdoor)' ? {
        friendly_location: fantastic5sVenue
      } : {})
    };

    if (selectionId) {
      await updateMutation.mutateAsync({ id: selectionId, data });
      toast.success(publish ? 'Selection published!' : 'Selection saved');
      if (publish && !isRepublish) {
        // Push is independent of email preferences and email delivery failures.
        const selectedPlayerEmails = [...new Set(Object.values(selections).filter(Boolean))];
        await sendSelectionPush({ emails: selectedPlayerEmails, competition, matchName, matchDate, clubId, selectionId });
        // Create notifications for selected players
        const notificationsToCreate = selectedPlayerEmails.map((email) => ({
          user_email: email,
          type: 'team_selection',
          title: 'Selected for Match',
          message: `You've been selected for ${competition}${matchName ? ' - ' + matchName : ''} on ${format(new Date(matchDate), 'd MMMM yyyy')}. Click to view team`,
          link_page: 'SelectionView',
          link_params: `clubId=${clubId}&selectionId=${selectionId}`,
          related_id: selectionId
        }));
        await base44.entities.Notification.bulkCreate(notificationsToCreate);

        // Reserve notifications (named reserves only) — push, in-app, email and SMS
        const reserveTypeMap = Object.fromEntries(reserveEntries.map((r) => [r.email, r.type]));
        for (const type of ['home', 'away']) {
          const typeEmails = reserveEntries.filter((r) => (r.type || 'home') === type).map((r) => r.email);
          if (typeEmails.length > 0) {
            await sendSelectionPush({ emails: typeEmails, competition, matchName, matchDate, clubId, selectionId, message: `You've been selected as ${type === 'away' ? 'an away' : 'a home'} reserve for ${competition}${matchName ? ' vs ' + matchName : ''} on ${format(new Date(matchDate), 'd MMMM yyyy')}` });
          }
        }
        const reserveNotifications = reserveEntries.map((r) => ({
          user_email: r.email,
          type: 'team_selection',
          title: 'Selected as Reserve',
          message: `You've been selected as ${r.type === 'away' ? 'an away' : 'a home'} reserve for ${competition} on ${format(new Date(matchDate), 'd MMMM yyyy')}. Click to view team`,
          link_page: 'SelectionView',
          link_params: `clubId=${clubId}&selectionId=${selectionId}`,
          related_id: selectionId
        }));
        if (reserveNotifications.length > 0) {
          await base44.entities.Notification.bulkCreate(reserveNotifications);
        }
        await sendSelectionEmails(selectionId, reserveEntries, null, notifySquadList);
        navigate(createPageUrl('Selection') + `?clubId=${clubId}`);
      } else if (isRepublish) {
        // If the ticked rinks changed since the previous publish, move the
        // previously booked rinks to the newly selected ones
        const prevRinks = (existingSelection.selected_rinks || []).map(Number).sort((a, b) => a - b);
        const nextRinks = selectedRinks.map(Number).sort((a, b) => a - b);
        if (prevRinks.join(',') !== nextRinks.join(',')) {
          try {
            const res = await base44.functions.invoke('updateTeamSelection', {
              action: 'move_bookings',
              clubId,
              selectionId,
              data: {
                oldRinks: prevRinks,
                newRinks: nextRinks,
                bookingDate: existingSelection.match_date,
                startTime: existingSelection.match_start_time,
                endTime: existingSelection.match_end_time
              }
            });
            const { moved = 0, cancelled = 0, blocked = [] } = res?.data || {};
            if (moved > 0 || cancelled > 0) {
              toast.success(`Rink bookings moved to the new rinks (${moved} moved${cancelled ? `, ${cancelled} cancelled` : ''})`);
              queryClient.invalidateQueries({ queryKey: ['bookings'] });
            }
            if (blocked.length > 0) {
              toast.warning(`${blocked.length} booking(s) couldn't be moved — the new rink is already booked at that time`);
            }
          } catch (moveErr) {
            toast.error('Failed to move rink bookings — update them from Bookings Admin');
            console.warn(moveErr);
          }
        }
        const currentPlayerEmails = [...new Set(Object.values(selections).filter(Boolean))];
        const originalPlayerEmails = [...new Set(Object.values(originalSelections).filter(Boolean))];
        const newlyAddedEmails = currentPlayerEmails.filter((email) => !originalPlayerEmails.includes(email));

        const prevReserveMap = new Map((originalReserves || []).filter((r) => r && r.email).map((r) => [r.email, r.type]));
        const newlyAddedReserves = reserveEntries.filter((r) => !prevReserveMap.has(r.email));
        const typeChangedReserves = reserveEntries.filter((r) => prevReserveMap.has(r.email) && prevReserveMap.get(r.email) !== r.type);

        // Who gets notified: the whole team, or only those changed since the last publication
        const notifyAll = notifyMode === 'all';
        const notifyPlayerEmails = notifyAll ? currentPlayerEmails : newlyAddedEmails;
        const reserveNotify = notifyAll ? reserveEntries : [...newlyAddedReserves, ...typeChangedReserves];
        const reserveNotifyTypeMap = Object.fromEntries(reserveNotify.map((r) => [r.email, r.type]));

        if (notifyPlayerEmails.length > 0) {
          await sendSelectionPush({ emails: notifyPlayerEmails, competition, matchName, matchDate, clubId, selectionId });
          const notificationsToCreate = notifyPlayerEmails.map((email) => ({
            user_email: email,
            type: 'team_selection',
            title: 'Selected for Match',
            message: `You've been selected for ${competition}${matchName ? ' - ' + matchName : ''} on ${format(new Date(matchDate), 'd MMMM yyyy')}. Click to view team`,
            link_page: 'SelectionView',
            link_params: `clubId=${clubId}&selectionId=${selectionId}`,
            related_id: selectionId
          }));
          await base44.entities.Notification.bulkCreate(notificationsToCreate);
        }

        if (reserveNotify.length > 0) {
          for (const type of ['home', 'away']) {
            const typeEmails = reserveNotify.filter((r) => (r.type || 'home') === type).map((r) => r.email);
            if (typeEmails.length > 0) {
              await sendSelectionPush({ emails: typeEmails, competition, matchName, matchDate, clubId, selectionId, message: `You've been selected as ${type === 'away' ? 'an away' : 'a home'} reserve for ${competition}${matchName ? ' vs ' + matchName : ''} on ${format(new Date(matchDate), 'd MMMM yyyy')}` });
            }
          }
          const reserveNotifications = reserveNotify.map((r) => ({
            user_email: r.email,
            type: 'team_selection',
            title: 'Selected as Reserve',
            message: `You've been selected as ${r.type === 'away' ? 'an away' : 'a home'} reserve for ${competition} on ${format(new Date(matchDate), 'd MMMM yyyy')}. Click to view team`,
            link_page: 'SelectionView',
            link_params: `clubId=${clubId}&selectionId=${selectionId}`,
            related_id: selectionId
          }));
          await base44.entities.Notification.bulkCreate(reserveNotifications);
        }

        const notifyEmails = [...notifyPlayerEmails, ...reserveNotify.map((r) => r.email)];

        if (notifyEmails.length > 0) {
          // Email the chosen audience (and SMS when the club has it enabled)
          await sendSelectionEmails(selectionId, reserveNotify, notifyEmails, notifySquadList);
        }
        navigate(createPageUrl('Selection') + `?clubId=${clubId}`);
      }
    } else {
      const result = await createMutation.mutateAsync(data);
      const newId = result?.data?.id || result?.id;
      if (publish) {
        toast.success('Selection published!');
        // Push is independent of email preferences and email delivery failures.
        const selectedPlayerEmails = [...new Set(Object.values(selections).filter(Boolean))];
        await sendSelectionPush({ emails: selectedPlayerEmails, competition, matchName, matchDate, clubId, selectionId: newId });
        const notificationsToCreate = selectedPlayerEmails.map((email) => ({
          user_email: email,
          type: 'team_selection',
          title: 'Selected for Match',
          message: `You've been selected for ${competition}${matchName ? ' - ' + matchName : ''} on ${format(new Date(matchDate), 'd MMMM yyyy')}. Click to view team`,
          link_page: 'SelectionView',
          link_params: `clubId=${clubId}&selectionId=${newId}`,
          related_id: newId
        }));
        await base44.entities.Notification.bulkCreate(notificationsToCreate);

        // Reserve notifications (named reserves only)
        const reserveTypeMap2 = Object.fromEntries(reserveEntries.map((r) => [r.email, r.type]));
        for (const type of ['home', 'away']) {
          const typeEmails = reserveEntries.filter((r) => (r.type || 'home') === type).map((r) => r.email);
          if (typeEmails.length > 0) {
            await sendSelectionPush({ emails: typeEmails, competition, matchName, matchDate, clubId, selectionId: newId, message: `You've been selected as ${type === 'away' ? 'an away' : 'a home'} reserve for ${competition}${matchName ? ' vs ' + matchName : ''} on ${format(new Date(matchDate), 'd MMMM yyyy')}` });
          }
        }
        const reserveNotifications2 = reserveEntries.map((r) => ({
          user_email: r.email,
          type: 'team_selection',
          title: 'Selected as Reserve',
          message: `You've been selected as ${r.type === 'away' ? 'an away' : 'a home'} reserve for ${competition} on ${format(new Date(matchDate), 'd MMMM yyyy')}. Click to view team`,
          link_page: 'SelectionView',
          link_params: `clubId=${clubId}&selectionId=${newId}`,
          related_id: newId
        }));
        if (reserveNotifications2.length > 0) {
          await base44.entities.Notification.bulkCreate(reserveNotifications2);
        }
        await sendSelectionEmails(newId, reserveEntries, null, notifySquadList);
        navigate(createPageUrl('Selection') + `?clubId=${clubId}`);
      } else {
        toast.success('Selection saved as draft');
        navigate(createPageUrl('SelectionEditor') + `?clubId=${clubId}&selectionId=${newId}`);
      }
    }
  };

  // Create the match's bookings one at a time. A parallel burst of invokes gets
  // throttled and any single rejection silently aborted the whole batch, so the
  // match ended up with no bookings and no message for the user.
  const createBookingsOneByOne = async (bookings) => {
    const created = [];
    const failures = [];
    for (const booking of bookings) {
      try {
        await createBookingMutation.mutateAsync(booking);
        created.push(booking);
      } catch (err) {
        failures.push({
          booking,
          message: err?.response?.data?.error || err?.data?.error || err?.message || 'Booking failed',
        });
      }
    }
    return { created, failures };
  };

  const reportBookingResult = (created, failures) => {
    const message = failures.length > 0
      ? `${created.length} booking(s) created. ${failures.length} failed: ${failures[0].message}`
      : created.length > 0 ? `${created.length} booking(s) created for the match` : 'No bookings were created';
    setBookingFeedback({ type: failures.length > 0 || created.length === 0 ? 'error' : 'success', message });
    if (created.length > 0) {
      toast.success(`${created.length} booking(s) created for the match`);
    }
    if (failures.length > 0) {
      toast.error(`${failures.length} booking(s) failed: ${failures[0].message}`);
    }
    if (created.length === 0 && failures.length === 0) {
      toast.error('No bookings were created');
    }
  };

  const handleBookRinks = async () => {
    if (isBookingRinks) return;
    if (!competition || selectedRinks.length === 0 || !matchStartTime || !matchEndTime || !matchDate || !user || !club) {
      setBookingFeedback({ type: 'error', message: 'Please fill in all match details and wait for the club to finish loading.' });
      return;
    }
    if (matchEndTime <= matchStartTime) {
      setBookingFeedback({ type: 'error', message: 'The end time must be after the start time.' });
      return;
    }
    setBookingFeedback(null);
    setIsBookingRinks(true);
    try {
    // Generate sessions based on club's custom sessions (if enabled) or session_duration.
    // Mirrors the server-side generateSessions logic in fixtureHelpers.ts so that
    // clubs with custom session grids (e.g. 10:00-12:00, 12:00-13:00, 13:00-14:00)
    // get every session booked between start and end time.
    const generateRinkSessions = (startTime, endTime, clubData) => {
      if (clubData?.use_custom_sessions && clubData?.custom_sessions?.length > 0) {
        return clubData.custom_sessions.filter(s =>
          s.start < endTime && s.end > startTime
        );
      }
      const sessions = [];
      let current = startTime;
      const durationMinutes = Math.round((clubData?.session_duration || 2) * 60);
      while (current < endTime) {
        const [h, m] = current.split(':').map(Number);
        const totalMinutes = h * 60 + m + durationMinutes;
        let sessionEnd = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0') + ':' + String(totalMinutes % 60).padStart(2, '0');
        if (sessionEnd > endTime) sessionEnd = endTime;
        sessions.push({ start: current, end: sessionEnd });
        current = sessionEnd;
      }
      return sessions;
    };

    const green = activeRinkGreen;
    const greenSettings = activeRinkConfig;
    const sessions = generateRinkSessions(matchStartTime, matchEndTime, greenSettings);

    if (sessions.length === 0) {
      setBookingFeedback({ type: 'error', message: "These times do not match any of the club's sessions." });
      return;
    }

    const bookerName = `${competition}${matchName ? ` vs ${matchName}` : ''}`;
    const rinkCount = activeRinkCount;
    const allRinks = Array.from({ length: rinkCount }, (_, i) => i + 1);

    const clashes = [];
    const nonClashingBookings = [];

    // Build proposed slots from generated sessions, accounting for other proposed slots in same batch
    const proposedSlots = [];
    for (const rinkNum of selectedRinks) {
      for (const session of sessions) {
        proposedSlots.push({ rink: rinkNum, startTime: session.start, endTime: session.end });
      }
    }

    for (const { rink: rinkNum, startTime: slotStart, endTime: slotEnd } of proposedSlots) {
      const slotEndStr = slotEnd;

      const existingBooking = existingBookings.find(
        (b) => b.rink_number === rinkNum &&
        b.start_time < slotEnd &&
        b.end_time > slotStart &&
        getBookingGreen(b, club) === green &&
        b.status !== 'cancelled' &&
        b.status !== 'rejected'
      );

      const proposed = {
        club_id: clubId,
        rink_number: rinkNum,
        green_type: green,
        date: matchDate,
        start_time: slotStart,
        end_time: slotEndStr,
        status: 'approved',
        competition_type: 'Club',
        booker_name: bookerName,
        booker_email: user.email,
        notes: `${competition}${matchName ? ` vs ${matchName}` : ''}`,
        admin_notes: '__selection__'
      };

      if (existingBooking) {
        // Find a suggested free rink at the same time
        const usedRinksAtTime = new Set([
        ...existingBookings.
        filter((b) => b.start_time < slotEnd && b.end_time > slotStart && getBookingGreen(b, club) === green && b.status !== 'cancelled' && b.status !== 'rejected').
        map((b) => b.rink_number),
        ...proposedSlots.
        filter((s) => s.startTime < slotEnd && s.endTime > slotStart && s.rink !== rinkNum).
        map((s) => s.rink)]
        );
        const suggestedRink = allRinks.find((r) => !usedRinksAtTime.has(r)) || null;

        clashes.push({ proposedBooking: proposed, existingBooking, suggestedRink });
      } else {
        nonClashingBookings.push(proposed);
      }
    }

    if (clashes.length === 0) {
      const { created, failures } = await createBookingsOneByOne(nonClashingBookings);
      queryClient.invalidateQueries({ queryKey: ['bookings', clubId, matchDate] });
      reportBookingResult(created, failures);
    } else {
      setClashData({ clashes, nonClashingBookings });
      setClashModalOpen(true);
    }
    } catch (error) {
      setBookingFeedback({ type: 'error', message: error?.response?.data?.error || error.message || 'Could not book rinks.' });
    } finally {
      setIsBookingRinks(false);
    }
  };

  const handleClashProceed = async (bookingsToCreate) => {
    if (bookingsToCreate.length === 0) {
      toast.info('No bookings to create');
      setClashModalOpen(false);
      return;
    }
    if (isBookingRinks) return;
    setIsBookingRinks(true);
    setBookingFeedback(null);
    try {
      const { created, failures } = await createBookingsOneByOne(bookingsToCreate);
      queryClient.invalidateQueries({ queryKey: ['bookings', clubId, matchDate] });
      // Reflect any rink changes made in the clash modal back to the Select Rinks checkboxes
      if (created.length > 0) {
        const bookedRinks = [...new Set(created.map((b) => b.rink_number))].sort((a, b) => a - b);
        setSelectedRinks(bookedRinks);
      }
      reportBookingResult(created, failures);
      setClashModalOpen(false);
    } catch (error) {
      setBookingFeedback({ type: 'error', message: error?.response?.data?.error || error.message || 'Could not book rinks.' });
    } finally {
      setIsBookingRinks(false);
    }
  };

  const handleSelectionChange = (position, memberEmail, member) => {
    const previousEmail = selections[position];

    // If removing a player, delete their availability record
    if (previousEmail && !memberEmail) {
      const availabilityRecord = existingAvailabilities.find((a) => a.user_email === previousEmail);
      if (availabilityRecord) {
        deleteAvailabilityMutation.mutate(availabilityRecord.id);
      }
    }

    setSelections((prev) => ({
      ...prev,
      [position]: memberEmail
    }));

    // Record the picked member's display name so members sharing an email
    // (e.g. family members) display as the person actually selected
    setSelectionNames((prev) => {
      const next = { ...prev };
      if (memberEmail && member) {
        next[position] = member.first_name && member.surname
          ? `${member.first_name} ${member.surname}`
          : member.user_name || memberEmail;
      } else {
        delete next[position];
      }
      return next;
    });
  };

  // ── Reserve handlers (reserves stored in their own fields, never in `selections`) ──
  const handleReserveChange = (slot, email, member) => {
    setReserves((prev) => prev.map((r) => r.slot === slot ? { ...r, email: email || '', type: r.type || 'home' } : r));
    setSelectionNames((prev) => {
      const next = { ...prev };
      if (email && member) {
        next[`reserve_${slot}`] = member.first_name && member.surname
          ? `${member.first_name} ${member.surname}`
          : member.user_name || email;
      } else {
        delete next[`reserve_${slot}`];
      }
      return next;
    });
  };

  const handleReserveRemove = (slot) => {
    setReserves((prev) => prev.filter((r) => r.slot !== slot));
    setSelectionNames((prev) => {
      const next = { ...prev };
      delete next[`reserve_${slot}`];
      return next;
    });
  };

  const handleReserveTypeChange = (slot, type) => {
    setReserves((prev) => prev.map((r) => r.slot === slot ? { ...r, type } : r));
  };

  const handleAddReserve = (defaultType) => {
    setReserves((prev) => {
      const used = new Set(prev.map((r) => r.slot));
      let slot = 1;
      while (used.has(slot) && slot < 5) slot++;
      return [...prev, { slot, email: '', type: defaultType }];
    });
  };

  const handlePickReservesChange = (next) => {
    if (!next && reserves.some((r) => r.email)) {
      const ok = window.confirm('Reserves have already been chosen. Turning off Pick reserves will remove them. Continue?');
      if (!ok) return;
      setReserves([]);
      setReservesMode('squad');
      setSelectionNames((prev) => {
        const nextNames = { ...prev };
        reserves.forEach((r) => { delete nextNames[`reserve_${r.slot}`]; });
        return nextNames;
      });
    }
    setPickReserves(next);
  };

  // ── Extra access for this match (additional selectors / live scorers) ──
  const memberNameOf = (m) =>
    m?.first_name && m?.surname ? `${m.first_name} ${m.surname}` : (m?.user_name || m?.user_email || '');

  const notifyAccessGranted = async (person, label) => {
    const opponentLabel = opponentName || matchName;
    const message = `You've been given ${label} for ${competition}${opponentLabel ? ' vs ' + opponentLabel : ''} on ${format(new Date(matchDate), 'd MMMM yyyy')}`;
    await sendSelectionPush({
      emails: [person.email],
      competition,
      matchName: opponentLabel,
      matchDate,
      clubId,
      selectionId,
      message,
    });
    await base44.entities.Notification.bulkCreate([{
      user_email: person.email,
      type: 'team_selection',
      title: 'Match Access Granted',
      message,
      link_page: 'Selection',
      link_params: `clubId=${clubId}`,
      related_id: selectionId,
    }]);
  };

  // Full replacement lists — the backend validates every email and keeps the
  // original granted_by / granted_at for people who already had access
  const persistAccess = async (nextSelectors, nextScorers, added = null) => {
    setSavingAccess(true);
    try {
      const res = await base44.functions.invoke('updateTeamSelection', {
        action: 'set_elevated_access',
        clubId,
        selectionId,
        data: {
          additional_selectors: nextSelectors.map((p) => p.email),
          additional_live_scorers: nextScorers.map((p) => p.email),
        },
      });
      if (res?.data?.error) throw new Error(res.data.error);
      setAdditionalSelectors(res?.data?.additional_selectors || nextSelectors);
      setAdditionalScorers(res?.data?.additional_live_scorers || nextScorers);
      queryClient.invalidateQueries({ queryKey: ['selection', selectionId] });
      queryClient.invalidateQueries({ queryKey: ['selections'] });
      if (added) await notifyAccessGranted(added.person, added.label);
      toast.success('Match access updated');
    } catch (error) {
      toast.error(error?.response?.data?.error || error.message || 'Could not update match access');
    } finally {
      setSavingAccess(false);
    }
  };

  const handleAddSelector = (email) => {
    const member = members.find((m) => m.user_email === email);
    if (!member || additionalSelectors.some((p) => p.email === email)) return;
    const person = { email, name: memberNameOf(member) };
    const next = [...additionalSelectors, person];
    if (!selectionId) {
      setAdditionalSelectors(next);
      return;
    }
    persistAccess(next, additionalScorers, { person, label: 'selector access' });
  };

  const handleAddScorer = (email) => {
    const member = members.find((m) => m.user_email === email);
    if (!member || additionalScorers.some((p) => p.email === email)) return;
    const person = { email, name: memberNameOf(member) };
    const next = [...additionalScorers, person];
    if (!selectionId) {
      setAdditionalScorers(next);
      return;
    }
    persistAccess(additionalSelectors, next, { person, label: 'live scoring access' });
  };

  const handleRemoveSelector = (person) => {
    if (!confirm(`Remove selector access for ${person.name || person.email}? They will lose access immediately.`)) return;
    const next = additionalSelectors.filter((p) => p.email !== person.email);
    if (!selectionId) {
      setAdditionalSelectors(next);
      return;
    }
    persistAccess(next, additionalScorers);
  };

  const handleRemoveScorer = (person) => {
    if (!confirm(`Remove live scoring access for ${person.name || person.email}? They will lose access immediately.`)) return;
    const next = additionalScorers.filter((p) => p.email !== person.email);
    if (!selectionId) {
      setAdditionalScorers(next);
      return;
    }
    persistAccess(additionalSelectors, next);
  };

  const handleCompetitionChange = (compName) => {
    setCompetition(compName);
    // Rink-print default: from the matching Competition record, or true for the built-ins
    const compForRinks = competitions.find((c) => c.name === compName);
    setShowRinksOnScorecards(compForRinks ? compForRinks.show_rinks_on_scorecards !== false : true);
    if (compName === 'Friendly') {
      setSelectedRinks([]);
      setHomeRinks(friendlyNumRinks);
    } else if (compName === 'Top Club' || compName === 'Top Club (Outdoor)') {
      setHomeRinks(5);
      setSelectedRinks([]);
    } else {
      const comp = competitions.find((c) => c.name === compName);
      if (comp) {
        setHomeRinks(comp.home_rinks);
        setSelectedRinks([]);
      }
    }
  };

  const handleHomeRinksChange = (value) => {
    const numRinks = parseInt(value);
    setHomeRinks(numRinks);
    setSelectedRinks([]);
  };

  const toggleRinkSelection = (rinkNum) => {
    if (selectedRinks.includes(rinkNum)) {
      if (selectedRinks.length > 1) {
        setSelectedRinks(selectedRinks.filter((r) => r !== rinkNum));
      }
    } else if (selectedRinks.length < homeRinks) {
      setSelectedRinks([...selectedRinks, rinkNum].sort((a, b) => a - b));
    }
  };

  const selectedEmails = Object.values(selections).filter(Boolean);

  // Filter members based on the fixture's gender (when linked) or the competition's
  const activeCompetition = competitions.find((c) => c.name === competition);
  // A linked fixture's own gender fully governs eligibility — Mixed opens the list to
  // everyone, even when the match type itself is a men's or women's competition
  const hasLinkedFixture = !!linkedFixture;
  const linkedFixtureGender = linkedFixture
    ? (linkedFixture.gender === 'men' || linkedFixture.gender === 'women' ? linkedFixture.gender : 'mixed')
    : null;
  const eligibilityGender = linkedFixtureGender || activeCompetition?.gender || 'mixed';
  const eligibilityAgeGroup = activeCompetition?.age_group;

  // Availability members recorded for the linked fixture
  const fixtureInterests = linkedFixtureInterests?.interests || [];
  const availabilityStatusByEmail = useMemo(
    () => new Map(fixtureInterests.map((i) => [i.user_email, i.status === 'unavailable' ? 'unavailable' : 'available'])),
    [linkedFixtureInterests]
  );
  const availabilityPreferredByEmail = useMemo(
    () => new Map(
      fixtureInterests
        .filter((i) => i.status !== 'unavailable' && i.preferred_position)
        .map((i) => [i.user_email, i.preferred_position])
    ),
    [linkedFixtureInterests]
  );
  // Stars and counts only ever reflect members who said they are available
  const interestedEmails = useMemo(() => {
    const compId = activeCompetition?.id;
    const fromCompetition = compId
      ? competitionInterests
        .filter((ci) => (ci.competition_ids || []).includes(compId))
        .map((ci) => ci.user_email)
      : [];
    const fromFixture = fixtureInterests
      .filter((i) => i.status !== 'unavailable')
      .map((i) => i.user_email);
    return new Set([...fromCompetition, ...fromFixture]);
  }, [activeCompetition, competitionInterests, linkedFixtureInterests]);
  // Everyone who answered for the fixture (available or unavailable) — the sign-ups list
  const signedMemberEmails = useMemo(
    () => new Set(fixtureInterests.map((i) => i.user_email)),
    [linkedFixtureInterests]
  );

  // Squad chosen for this selection
  const selectedSquad = squads.find((squad) => squad.id === squadId) || null;
  const squadMemberEmails = useMemo(() => {
    if (!selectedSquad) return [];
    const ids = new Set(selectedSquad.member_ids || []);
    return members.filter((m) => ids.has(m.id)).map((m) => m.user_email);
  }, [selectedSquad, members]);
  const notifySquadList = squadId && notifySquadMembers && club?.email_member_notifications ? squadMemberEmails : [];

  const baseFilteredMembers = React.useMemo(() => {
    // Always exclude social-only members from selection
    const nonSocialMembers = filterOutSocialMembers(members, normaliseMembershipTypes(club?.membership_types || []));
    const isSpecialFormat = competition === 'Friendly' || competition === 'Top Club' || competition === 'Top Club (Outdoor)' || competition === 'Fantastic 5s';
    if (!activeCompetition && !hasLinkedFixture) return nonSocialMembers;
    if (isSpecialFormat && !hasLinkedFixture) return nonSocialMembers;
    let filtered = [...nonSocialMembers];

    // Gender filter — a linked fixture's gender wins over the match type's
    if (eligibilityGender === 'men') {
      filtered = filtered.filter((m) => (m.gender || '').toLowerCase() === 'male');
    } else if (eligibilityGender === 'women') {
      filtered = filtered.filter((m) => (m.gender || '').toLowerCase() === 'female');
    }

    // Age filter
    if (eligibilityAgeGroup === 'o60' || eligibilityAgeGroup === 'u25') {
      const today = new Date();
      // Date of birth may be stored as ISO (yyyy-mm-dd) or UK format (dd/mm/yyyy)
      const parseDob = (dobStr) => {
        const str = String(dobStr).trim();
        const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
        if (isoMatch) return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
        const ukMatch = str.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
        if (ukMatch) return new Date(Number(ukMatch[3]), Number(ukMatch[2]) - 1, Number(ukMatch[1]));
        return null;
      };
      filtered = filtered.filter((m) => {
        if (!m.date_of_birth) return false;
        const dob = parseDob(m.date_of_birth);
        if (!dob || isNaN(dob.getTime())) return false;
        const age = Math.floor((today - dob) / (365.25 * 24 * 60 * 60 * 1000));
        if (eligibilityAgeGroup === 'o60') return age >= 60;
        if (eligibilityAgeGroup === 'u25') return age <= 25;
        return true;
      });
    }

    return filtered;
  }, [members, activeCompetition, competition, hasLinkedFixture, eligibilityGender, eligibilityAgeGroup]);

  // Only offer members who signed up for the linked fixture — plus anyone already picked,
  // so saved selections being re-opened never lose a player or their name
  const restrictToSignUps = !!linkedFixtureId && signedMemberEmails.size > 0 && !showAllMembers;
  const filteredMembers = useMemo(() => {
    const picked = [...selectedEmails, ...reserves.map((r) => r.email).filter(Boolean)];
    if (squadId) {
      const inSquad = new Set(squadMemberEmails);
      return baseFilteredMembers.filter((m) => inSquad.has(m.user_email) || picked.includes(m.user_email));
    }
    if (!restrictToSignUps) return baseFilteredMembers;
    return baseFilteredMembers.filter(
      (m) => signedMemberEmails.has(m.user_email) || picked.includes(m.user_email)
    );
  }, [baseFilteredMembers, squadId, squadMemberEmails, restrictToSignUps, signedMemberEmails, selectedEmails, reserves]);

  // Extra-access candidates: the full approved, non-left member list — never the
  // gender/sign-up filtered team list. Anyone who already holds the role
  // club-wide, or is already listed, is left out.
  const accessCandidates = useMemo(
    () => members.filter((m) => m.member_status !== 'left'),
    [members]
  );
  const selectorCandidates = useMemo(
    () => accessCandidates.filter((m) =>
      !['admin', 'selector'].includes(m.role) &&
      !additionalSelectors.some((p) => p.email === m.user_email)
    ),
    [accessCandidates, additionalSelectors]
  );
  const scorerCandidates = useMemo(
    () => accessCandidates.filter((m) =>
      !['admin', 'selector', 'live_scorer'].includes(m.role) &&
      !additionalScorers.some((p) => p.email === m.user_email)
    ),
    [accessCandidates, additionalScorers]
  );

  // Derive home/away player lists for captain dropdowns using rink numbers
  // Home rinks: 1..effectiveHomeRinks, Away rinks: effectiveHomeRinks+1..effectiveHomeRinks+effectiveAwayRinks
  // Note: effectiveHomeRinks/effectiveAwayRinks are defined below, so we compute inline here
  const _homeRinksCount = competition === 'Friendly' ? friendlyNumRinks : homeRinks;
  const _awayRinksCount = competition === 'Friendly' ? 0 : competitions.find((c) => c.name === competition)?.away_rinks || 0;
  const homeRinkNumbers = new Set(Array.from({ length: _homeRinksCount }, (_, i) => i + 1));
  const awayRinkNumbers = new Set(
    Array.from({ length: _awayRinksCount }, (_, i) => _homeRinksCount + i + 1)
  );
  const captainHomeOptions = [...new Set(
    Object.entries(selections).
    filter(([key, val]) => {
      if (!val) return false;
      const match = key.match(/^rink(\d+)_/);
      return match && homeRinkNumbers.has(parseInt(match[1]));
    }).
    map(([, val]) => val)
  )];
  const captainAwayOptions = [...new Set(
    Object.entries(selections).
    filter(([key, val]) => {
      if (!val) return false;
      const match = key.match(/^rink(\d+)_/);
      return match && awayRinkNumbers.has(parseInt(match[1]));
    }).
    map(([, val]) => val)
  )];

  const getMemberLabel = (email) => {
    const m = members.find((mb) => mb.user_email === email);
    return m?.first_name && m?.surname ? `${m.first_name} ${m.surname}` : m?.user_name || email;
  };

  // Wait for the membership and the selection to load, so an additional selector
  // is never shown "Access Denied" while their grant is still arriving
  const accessPending = !!user && (membershipLoading || (!!selectionId && selectionLoading));
  if (!canEditSelection && user && !accessPending) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center p-8">
          
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-red-100 flex items-center justify-center">
            <ShieldAlert className="w-10 h-10 text-red-500" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
          <p className="text-gray-600 mb-6">You need selector privileges to access this page.</p>
          <Link to={createPageUrl('Selection') + `?clubId=${clubId}`}>
            <Button className="bg-emerald-600 hover:bg-emerald-700">
              Back to Selections
            </Button>
          </Link>
        </motion.div>
      </div>);

  }

  const isTopClub = competition === 'Top Club';
  const isTopClubOutdoor = competition === 'Top Club (Outdoor)';
  const isFriendly = competition === 'Friendly';
  const isFantastic5s = competition === 'Fantastic 5s';
  const isSaving = createMutation.isPending || updateMutation.isPending;

  // Effective rink/player settings for Friendly
  const effectiveHomeRinks = isFriendly ? friendlyNumRinks : homeRinks;
  const effectivePlayersPerRink = isFriendly ?
  friendlyPlayersPerRink :
  competitions.find((c) => c.name === competition)?.players_per_rink || 4;
  const effectiveAwayRinks = isFriendly ? 0 : competitions.find((c) => c.name === competition)?.away_rinks || 0;
  const canShowFriendlyGrid = isFriendly && friendlyLocation && friendlyNumRinks > 0 && friendlyPlayersPerRink > 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8">
          
          <Link
            to={createPageUrl('Selection') + `?clubId=${clubId}`}
            className="inline-flex items-center text-gray-600 hover:text-gray-900 mb-4">
            
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Selections
          </Link>
          <h1 className="text-3xl font-bold text-gray-900">
            {selectionId ? 'Edit Selection' : 'New Selection'}
          </h1>
          <h2>A star against a player's name shows they have selected this competition as something they wish to be selected for.</h2>
          <h2>A red cross against a player's name indicates they are unavailable for this date.</h2>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pb-8">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}>
            
            <Card>
              <CardHeader>
                <CardTitle>Match Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Match type *</Label>
                  <Select value={competition} onValueChange={handleCompetitionChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select match type" />
                    </SelectTrigger>
                    <SelectContent>
                      {competitions.map((comp) =>
                      <SelectItem key={comp.id} value={comp.name}>{comp.name}</SelectItem>
                      )}
                      <SelectItem value="Fantastic 5s">Fantastic 5s</SelectItem>
                      <SelectItem value="Friendly">Friendly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {squads.length > 0 && (
                  <div>
                    <Label>Pick from squad</Label>
                    <Select value={squadId || 'all'} onValueChange={(v) => setSquadId(v === 'all' ? '' : v)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All members</SelectItem>
                        {squads.map((squad) => (
                          <SelectItem key={squad.id} value={squad.id}>
                            {squad.name} ({(squad.member_ids || []).length})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {squadId && club?.email_member_notifications && (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3">
                    <div>
                      <Label className="text-sm font-medium">Notify all squad members</Label>
                      <p className="text-xs text-gray-500 mt-0.5">Also emails squad members who are not picked</p>
                    </div>
                    <Switch checked={notifySquadMembers} onCheckedChange={setNotifySquadMembers} />
                  </div>
                )}

                {/* Friendly cascading options */}
                {competition === 'Friendly' &&
                <>
                    <div>
                      <Label>Location *</Label>
                      <Select value={friendlyLocation} onValueChange={(v) => {setFriendlyLocation(v);setSelections({});setSelectedRinks([]);}}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select location" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Home">Home</SelectItem>
                          <SelectItem value="Away">Away</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {friendlyLocation &&
                  <div>
                        <Label>Number of Rinks</Label>
                        <Select value={String(friendlyNumRinks)} onValueChange={(v) => {
                      const n = parseInt(v);
                      setFriendlyNumRinks(n);
                      setHomeRinks(n);
                      setSelectedRinks([]);
                      setSelections({});
                    }}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {[1, 2, 3, 4, 5, 6].map((n) => <SelectItem key={n} value={String(n)}>{n} Rink{n > 1 ? 's' : ''}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                  }

                    {friendlyLocation &&
                  <div>
                        <Label>Players per Rink</Label>
                        <Select value={String(friendlyPlayersPerRink)} onValueChange={(v) => {
                      setFriendlyPlayersPerRink(parseInt(v));
                      setSelections({});
                    }}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="2">2 (Pairs)</SelectItem>
                            <SelectItem value="3">3 (Triples)</SelectItem>
                            <SelectItem value="4">4 (Fours)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                  }
                  </>
                }
                <div>
                  <Label>Match Date *</Label>
                  <Input
                    type="date"
                    value={matchDate}
                    onChange={(e) => setMatchDate(e.target.value)} />
                  
                </div>
                <OpponentClubInput
                  value={matchName}
                  onChange={(text, clubPicked) => {
                    setMatchName(text);
                    setOpponentName(clubPicked ? clubPicked.club_name : text.replace(/^\s*(vs\.?|v)\s+/i, '').trim());
                    setOpponentClub(clubPicked);
                    if (!clubPicked) {
                      // Club removed — clear any auto-filled venue address
                      setVenueAddress('');
                      lastAutoFillRef.current = '';
                    }
                  }}
                  clubId={clubId}
                />

                {/* Venue address */}
                <div>
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="show-venue-address"
                      checked={showVenueAddress}
                      onCheckedChange={(checked) => {
                        setShowVenueAddress(checked);
                        if (checked) {
                          const loc = String(friendlyLocation || fantastic5sVenue || '').toLowerCase();
                          setVenueLocation(loc === 'away' ? 'away' : 'home');
                        } else {
                          // Toggled off — clear the address fields and options
                          setVenueAddress('');
                          setVenueLocation('home');
                          lastAutoFillRef.current = '';
                        }
                      }}
                    />
                    <Label htmlFor="show-venue-address" className="cursor-pointer">Display venue address</Label>
                  </div>
                  {showVenueAddress &&
                  <div className="mt-3 space-y-3 pl-6">
                      <RadioGroup value={venueLocation} onValueChange={setVenueLocation} className="flex flex-wrap gap-4">
                        <div className="flex items-center gap-2">
                          <RadioGroupItem value="home" id="venue-loc-home" />
                          <Label htmlFor="venue-loc-home" className="font-normal cursor-pointer">Home venue (our club)</Label>
                        </div>
                        <div className="flex items-center gap-2">
                          <RadioGroupItem value="away" id="venue-loc-away" />
                          <Label htmlFor="venue-loc-away" className="font-normal cursor-pointer">Away venue (opponent's club)</Label>
                        </div>
                      </RadioGroup>
                      <Textarea
                        rows={3}
                        value={venueAddress}
                        onChange={(e) => setVenueAddress(e.target.value)}
                        placeholder="e.g. Bowls Club House, Recreation Road, Andover, Hampshire SP10 1AA" />
                      
                      {venueLocation === 'home' && !(club?.venue_address || '').trim() &&
                  <p className="text-xs text-amber-700">
                          No club address saved.{' '}
                          <Link to={createPageUrl('Clubsettings') + `?clubId=${clubId}`} className="underline font-medium">
                            Add one in Club Settings
                          </Link>
                        </p>
                  }
                    </div>
                  }
                </div>

                {/* Fantastic 5s venue */}
                {isFantastic5s &&
                <div>
                    <Label>Venue</Label>
                    <Select value={fantastic5sVenue} onValueChange={setFantastic5sVenue}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select venue" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Home">Home</SelectItem>
                        <SelectItem value="Away">Away</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                }

                {/* Captain fields */}
                {competition && (captainHomeOptions.length > 0 || captainAwayOptions.length > 0) &&
                <div className="space-y-3 pt-2 border-t">
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Captains (optional)</p>
                    {captainHomeOptions.length > 0 &&
                  <div>
                        <Label>Home Captain</Label>
                        <MemberSearchSelect
                      members={members.filter((m) => captainHomeOptions.includes(m.user_email))}
                      value={homeCaptainEmail || null}
                      onValueChange={(v) => setHomeCaptainEmail(v || '')}
                      placeholder="Select home captain"
                      interestedEmails={interestedEmails} />
                    
                      </div>
                  }
                    {captainAwayOptions.length > 0 &&
                  <div>
                        <Label>Away Captain</Label>
                        <MemberSearchSelect
                      members={members.filter((m) => captainAwayOptions.includes(m.user_email))}
                      value={awayCaptainEmail || null}
                      onValueChange={(v) => setAwayCaptainEmail(v || '')}
                      placeholder="Select away captain"
                      interestedEmails={interestedEmails} />
                    
                      </div>
                  }
                  </div>
                }

                {(competition === 'Top Club' || competition === 'Top Club (Outdoor)') &&
                <div>
                    <Label>Location</Label>
                    <Select value={fantastic5sVenue} onValueChange={(v) => { setFantastic5sVenue(v); setSelectedRinks([]); }}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select location" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Home">Home</SelectItem>
                        <SelectItem value="Away">Away</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                }

                {competition && competition !== 'Fantastic 5s' &&
                 (competition === 'Friendly'
                   ? friendlyLocation === 'Home'
                   : (competition !== 'Top Club' || fantastic5sVenue === 'Home') &&
                     (competition !== 'Top Club (Outdoor)' || fantastic5sVenue === 'Home')) &&
                <>
                    <div>
                      <Label>Number of Home Rinks</Label>
                      <Select value={String(homeRinks)} onValueChange={handleHomeRinksChange} disabled>
                        <SelectTrigger className="opacity-60 cursor-not-allowed">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="0">0 Rinks</SelectItem>
                          <SelectItem value="1">1 Rink</SelectItem>
                          <SelectItem value="2">2 Rinks</SelectItem>
                          <SelectItem value="3">3 Rinks</SelectItem>
                          <SelectItem value="4">4 Rinks</SelectItem>
                          <SelectItem value="5">5 Rinks</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="flex items-center gap-2 mb-2">
                        <Home className="w-4 h-4" />
                        Select Rinks ({selectedRinks.length}/{homeRinks})
                        <InfoTooltip content="Choose which rinks will be used for home matches. The rinks shown are the ones on the green you select." />
                      </Label>
                      {isDualGreens(club) && (
                        <GreenSelector
                          greens={availableRinkGreens}
                          value={activeRinkGreen}
                          onChange={(nextGreen) => {
                            setRinkGreen(nextGreen);
                            setSelectedRinks([]);
                          }}
                          className="mb-2"
                        />
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        {Array.from({ length: activeRinkCount }, (_, i) => i + 1).map((rink) =>
                      <div
                        key={rink}
                        className="flex items-center gap-2 p-2 border rounded cursor-pointer hover:bg-gray-50"
                        onClick={() => toggleRinkSelection(rink)}>
                        
                            <Checkbox
                          checked={selectedRinks.includes(rink)}
                          onCheckedChange={() => toggleRinkSelection(rink)} />
                        
                            <span className="text-sm">Rink {rink}</span>
                          </div>
                      )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label>Start Time</Label>
                        <Select value={matchStartTime} onValueChange={setMatchStartTime}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {[...new Set([...generateTimeSlots(), ...(matchStartTime ? [matchStartTime] : [])])].sort().map((time) =>
                          <SelectItem key={time} value={time}>{time}</SelectItem>
                          )}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>End Time</Label>
                        <Select value={matchEndTime} onValueChange={setMatchEndTime}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {(() => {
                            const duration = activeRinkConfig.session_duration || 2;
                            const slots = generateTimeSlots().filter((t) => t > matchStartTime);
                            const endTimes = slots.map((time) => {
                              const [hour] = time.split(':').map(Number);
                              return `${String(hour + duration).padStart(2, '0')}:00`;
                            });
                            const closingTime = activeRinkConfig.closing_time || '21:00';
                            if (!endTimes.includes(closingTime)) endTimes.push(closingTime);
                            if (matchEndTime) endTimes.push(matchEndTime);
                            return [...new Set(endTimes)].sort().map((endTime) =>
                            <SelectItem key={endTime} value={endTime}>{endTime}</SelectItem>
                            );
                          })()}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={handleBookRinks}
                    disabled={isBookingRinks || selectedRinks.length === 0 || !user || !club}>
                    
                      {isBookingRinks ?
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" /> :

                    <CalendarPlus className="w-4 h-4 mr-2" />
                    }
                      {isBookingRinks ? 'Booking rinks...' : 'Book Rinks for Match'}
                    </Button>
                    <SelectionBookingStatus feedback={bookingFeedback} />
                  </>
                }

                {club?.module_sms_notifications &&
                <SmsNotificationControl
                  clubId={clubId}
                  enabled={sendSmsNotification}
                  onChange={setSendSmsNotification} />

                }

                <div className="pt-4 space-y-2">
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3">
                    <div>
                      <Label className="text-sm font-medium">Show rink numbers on scorecards</Label>
                      <p className="text-xs text-gray-500 mt-0.5">Turn off to leave booked rinks off the printed scorecards</p>
                    </div>
                    <Switch checked={showRinksOnScorecards} onCheckedChange={setShowRinksOnScorecards} />
                  </div>
<ScorecardButton
                    selectionId={selectionId}
                    clubId={clubId}
                    club={club}
                    showRinks={showRinksOnScorecards}
                    className="w-full" />
                  <Button
                    onClick={() => handleSave(false)}
                    variant="outline"
                    className="w-full"
                    disabled={isSaving || !competition}>
                    
                    {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                    Save Draft
                  </Button>
                  <Button
                    onClick={() => {
                      if (existingSelection?.status === 'published') {
                        setRepublishModalOpen(true);
                      } else {
                        handleSave(true, false);
                      }
                    }}
                    className="w-full bg-emerald-600 hover:bg-emerald-700"
                    disabled={isSaving || !competition}>
                    
                    {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                    {existingSelection?.status === 'published' ? 'Republish Selection' : 'Publish Selection'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="lg:col-span-2">
            
            {!!linkedFixtureId && signedMemberEmails.size > 0 && (
              <p className="mb-3 text-xs text-gray-500">
                {restrictToSignUps
                  ? `Showing members who signed up for this fixture (${signedMemberEmails.size}). `
                  : 'Showing all members. '}
                <button
                  type="button"
                  onClick={() => setShowAllMembers((v) => !v)}
                  className="font-medium text-emerald-700 hover:underline"
                >
                  {restrictToSignUps ? 'Show all members' : 'Show sign-ups only'}
                </button>
              </p>
            )}

            <FixtureAvailabilityProvider
              statusByEmail={availabilityStatusByEmail}
              preferredByEmail={availabilityPreferredByEmail}>
            {competition ?
            isFantastic5s ?
            <Fantastic5sSelectionGrid
              members={filteredMembers}
              selections={selections}
              selectionNames={selectionNames}
              selectedEmails={selectedEmails}
              onSelectionChange={handleSelectionChange}
              matchDate={matchDate}
              unavailabilities={unavailabilities}
              interestedEmails={interestedEmails} /> :

            isTopClub ?
            <TopClubSelectionGrid
              members={filteredMembers}
              selections={selections}
              selectionNames={selectionNames}
              selectedEmails={selectedEmails}
              onSelectionChange={handleSelectionChange}
              matchDate={matchDate}
              unavailabilities={unavailabilities}
              interestedEmails={interestedEmails} /> :

            isTopClubOutdoor ?
            <TopClubOutdoorSelectionGrid
              members={filteredMembers}
              selections={selections}
              selectionNames={selectionNames}
              selectedEmails={selectedEmails}
              onSelectionChange={handleSelectionChange}
              matchDate={matchDate}
              unavailabilities={unavailabilities}
              interestedEmails={interestedEmails} /> :

            isFriendly ?
            canShowFriendlyGrid ?
            <RinkSelectionGrid
              members={filteredMembers}
              selections={selections}
              selectionNames={selectionNames}
              selectedEmails={selectedEmails}
              onSelectionChange={handleSelectionChange}
              matchDate={matchDate}
              unavailabilities={unavailabilities}
              playersPerRink={effectivePlayersPerRink}
              homeRinks={effectiveHomeRinks}
              awayRinks={0}
              locationTag={friendlyLocation}
              interestedEmails={interestedEmails} /> :


            <Card>
                    <CardContent className="py-12 text-center text-gray-500">
                      Select Location, Number of Rinks and Players per Rink to build your team
                    </CardContent>
                  </Card> :


            <RinkSelectionGrid
              members={filteredMembers}
              selections={selections}
              selectionNames={selectionNames}
              selectedEmails={selectedEmails}
              onSelectionChange={handleSelectionChange}
              matchDate={matchDate}
              unavailabilities={unavailabilities}
              playersPerRink={effectivePlayersPerRink}
              homeRinks={effectiveHomeRinks}
              awayRinks={effectiveAwayRinks}
              interestedEmails={interestedEmails} /> :



            <Card>
                <CardContent className="py-12 text-center text-gray-500">
                  Select a competition to start building your team
                </CardContent>
              </Card>
            }
            </FixtureAvailabilityProvider>

            {/* Extra access for this match — role selectors/admins only */}
            {isSelector &&
            <div className="mt-4">
              <ElevatedAccessEditor
                selectorCandidates={selectorCandidates}
                scorerCandidates={scorerCandidates}
                selectors={additionalSelectors}
                scorers={additionalScorers}
                onAddSelector={handleAddSelector}
                onRemoveSelector={handleRemoveSelector}
                onAddScorer={handleAddScorer}
                onRemoveScorer={handleRemoveScorer}
              />
            </div>
            }

            {/* Reserves card — sits directly below the team grid, every competition type */}
            {competition &&
            <FixtureAvailabilityProvider
              statusByEmail={availabilityStatusByEmail}
              preferredByEmail={availabilityPreferredByEmail}>
            <div className="mt-4">
              <ReservesEditor
                pickReserves={pickReserves}
                onPickReservesChange={handlePickReservesChange}
                reservesMode={reservesMode}
                onReservesModeChange={setReservesMode}
                reserves={reserves}
                onReserveChange={handleReserveChange}
                onReserveRemove={handleReserveRemove}
                onReserveTypeChange={handleReserveTypeChange}
                onAddReserve={handleAddReserve}
                playerEmails={selectedEmails}
                members={filteredMembers}
                matchDate={matchDate}
                unavailabilities={unavailabilities}
                interestedEmails={interestedEmails}
                selectionNames={selectionNames}
                defaultReserveType={(friendlyLocation === 'Away' || fantastic5sVenue === 'Away') ? 'away' : 'home'}
              />
            </div>
            </FixtureAvailabilityProvider>
            }
          </motion.div>
        </div>
      </div>

      {/* Republish — choose who gets notified */}
      <RepublishNotifyModal
        open={republishModalOpen}
        isSaving={isSaving}
        onClose={() => setRepublishModalOpen(false)}
        onChoose={(mode) => { setRepublishModalOpen(false); handleSave(true, true, mode); }} />

      <RinkClashModal
        open={clashModalOpen}
        clashes={clashData.clashes}
        nonClashingBookings={clashData.nonClashingBookings}
        allBookings={existingBookings}
        club={club}
        onProceed={handleClashProceed}
        onClose={() => setClashModalOpen(false)}
        isLoading={isBookingRinks} />
      
    </div>);

}