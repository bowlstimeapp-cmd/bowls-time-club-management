import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, startOfToday } from 'date-fns';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { useSearchParams, useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import TimeSlotGrid from '@/components/booking/TimeSlotGrid';
import { getGreenTypes, isDualGreens, getBookingGreen, withRinkConfig, endTimeForStart, GREEN_LABELS } from '@/lib/rinkConfig';
import DateSelector from '@/components/booking/DateSelector';
import GreenSelector from '@/components/booking/GreenSelector';
import BookingModal from '@/components/booking/BookingModal';
import BulkBookingModal from '@/components/booking/BulkBookingModal';
import BookingDetailModal from '@/components/booking/BookingDetailModal';
import EditBookingDetailsModal from '@/components/booking/EditBookingDetailsModal';
import InfoTooltip from '@/components/InfoTooltip';
import { CalendarRange, Copy, PlayCircle } from 'lucide-react';
import DailyBookingsSummary from '@/components/booking/DailyBookingsSummary';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import NewUserTour, { isTourEnabled, hasTourBeenDismissed, TOUR_DATE, TOUR_DATE_STRING, pauseTour, getTourPausedStep, clearTourPause, dismissTour, ResumeTourModal } from '@/components/tour/NewUserTour';
import TourBookingModal from '@/components/tour/TourBookingModal';
import KioskLogin from '@/components/kiosk/KioskLogin';
import KioskSessionWrapper from '@/components/kiosk/KioskSessionWrapper';
import { useKiosk } from '@/lib/KioskContext';
import LeagueResultModal from '@/components/leagues/LeagueResultModal';
import OnboardingModal from '@/components/club/NewClubWelcomeModal';
import { ONBOARDING_ITEMS } from '@/lib/onboardingChecklist';
import MoveJustificationDialog from '@/components/booking/MoveJustificationDialog';

export default function BookRink() {
  const [searchParams] = useSearchParams();
  const clubId = searchParams.get('clubId');
  const navigate = useNavigate();
  
  const [selectedDate, setSelectedDate] = useState(startOfToday());
  const [greenType, setGreenType] = useState(null);
  const [selectedSlots, setSelectedSlots] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [pastDateErrorOpen, setPastDateErrorOpen] = useState(false);
  const [bookingDetailOpen, setBookingDetailOpen] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [user, setUser] = useState(null);
  const [joiningRollup, setJoiningRollup] = useState(false);
  const [deletingBooking, setDeletingBooking] = useState(false);
  const [editBookingOpen, setEditBookingOpen] = useState(false);
  const [savingBookingDetails, setSavingBookingDetails] = useState(false);
  const [bulkDeleteMode, setBulkDeleteMode] = useState(false);
  const [bulkDeleteSelected, setBulkDeleteSelected] = useState([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [copyMode, setCopyMode] = useState(false);
  const [pendingMove, setPendingMove] = useState(null);
  const [sendingMoveEmail, setSendingMoveEmail] = useState(false);
  const { kioskMember, setKioskMember } = useKiosk();
  const [resultPrompt, setResultPrompt] = useState(null); // { fixture, league, homeTeam, awayTeam, userTeamId }

  // Onboarding modal state
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Tour state
  const [tourStep, setTourStep] = useState(-1); // -1 = not started
  const [showResumeTour, setShowResumeTour] = useState(false);
  const [tourBooking, setTourBooking] = useState(null); // temp in-memory booking (single)
  const [tourBookings2, setTourBookings2] = useState([]); // temp double session bookings
  const [tourModalOpen, setTourModalOpen] = useState(false); // tour booking modal (single)
  const [tourModal2Open, setTourModal2Open] = useState(false); // tour booking modal (double)
  const [tourModalSubStep, setTourModalSubStep] = useState('select'); // 'select' | 'submit'
  const tourSlot1Ref = useRef(null);
  const tourSlot2Ref = useRef(null);
  const tourSlot1_10Ref = useRef(null);
  const tourBookingCellRef = useRef(null);
  const tourCancelBtnRef = useRef(null);
  const tourNavRinkRef = useRef(null);
  const tourNavMyBookingsRef = useRef(null);
  const tourBookBtnRef = useRef(null);

  const queryClient = useQueryClient();

  useEffect(() => {
    const loadUser = async () => {
      const currentUser = await base44.auth.me();
      setUser(currentUser);

      // Check onboarding checklist for club admins — if incomplete, show the onboarding modal
      if (clubId) {
        try {
          const memberships = await base44.entities.ClubMembership.filter({ club_id: clubId, user_email: currentUser.email });
          const userMembership = memberships[0];
          const isAdmin = userMembership?.role === 'admin' && userMembership?.status === 'approved';
          if (isAdmin) {
            const clubs = await base44.entities.Club.filter({ id: clubId });
            const clubData = clubs[0];
            const completedItems = clubData?.onboarding_completed_items || [];
            const allComplete = ONBOARDING_ITEMS.every(item => completedItems.includes(item.key));
            const sessionDismissed = sessionStorage.getItem('bowlstime_onboarding_dismissed_session_' + clubId) === 'true';
            if (!allComplete && !sessionDismissed) {
              setShowOnboarding(true);
              return;
            }
          }
        } catch (e) { /* if check fails, proceed with tour as normal */ }
      }

      // Check for paused tour first (resume prompt)
      const pausedStep = getTourPausedStep();
      if (pausedStep !== null && !(await hasTourBeenDismissed(currentUser))) {
        setShowResumeTour(true);
        return;
      }
      // Check if tour should be shown fresh
      if (isTourEnabled() && !(await hasTourBeenDismissed(currentUser))) {
        setTourStep(0);
      }
    };
    loadUser();
  }, []);

useEffect(() => {
  window.scrollTo(0, 0);
}, []);

// Step 12: detect when user clicks "My Bookings" nav item and pause tour at 13
useEffect(() => {
  if (tourStep !== 12) return;
  const handler = (e) => {
    const target = e.target.closest('a');
    if (!target) return;
    const href = target.getAttribute('href') || '';
    if (href.includes('MyBookings')) {
      pauseTour(13);
    }
  };
  document.addEventListener('click', handler, true);
  return () => document.removeEventListener('click', handler, true);
}, [tourStep]);

  // Redirect to club selector if no club selected
  useEffect(() => {
    if (!clubId) {
      navigate(createPageUrl('ClubSelector'));
    }
  }, [clubId, navigate]);

  // Check membership
  const { data: membership, isLoading: membershipLoading } = useQuery({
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

  // Redirect if not approved member
  useEffect(() => {
    if (!membershipLoading && user && !membership?.status) {
      navigate(createPageUrl('ClubSelector'));
    } else if (!membershipLoading && membership && membership.status !== 'approved') {
      navigate(createPageUrl('ClubSelector'));
    }
  }, [membership, membershipLoading, user, navigate]);

  const { data: club } = useQuery({
    queryKey: ['club', clubId],
    queryFn: async () => {
      const clubs = await base44.entities.Club.filter({ id: clubId });
      return clubs[0];
    },
    enabled: !!clubId,
  });

  const { data: members = [] } = useQuery({
    queryKey: ['members', clubId],
    queryFn: () => base44.entities.ClubMembership.filter({ club_id: clubId, status: 'approved' }),
    enabled: !!clubId && !!club?.open_rollups,
  });

  const dateString = format(selectedDate, 'yyyy-MM-dd');

  const { data: leagueFixtures = [] } = useQuery({
    queryKey: ['leagueFixtures', clubId, dateString],
    queryFn: () => base44.entities.LeagueFixture.filter({ club_id: clubId, match_date: dateString }),
    enabled: !!clubId,
  });

  const { data: leagueTeams = [] } = useQuery({
    queryKey: ['leagueTeams', clubId],
    queryFn: () => base44.entities.LeagueTeam.filter({ club_id: clubId }),
    enabled: !!clubId,
  });

  const { data: leagues = [] } = useQuery({
    queryKey: ['leagues', clubId],
    queryFn: () => base44.entities.League.filter({ club_id: clubId }),
    enabled: !!clubId,
  });

  // All fixtures for the club (used for result prompt)
  const { data: allLeagueFixtures = [] } = useQuery({
    queryKey: ['allLeagueFixtures', clubId],
    queryFn: () => base44.entities.LeagueFixture.filter({ club_id: clubId }),
    enabled: !!clubId && !!user?.email,
  });

  // After fixtures + teams load, find the first unscored fixture (booking start
  // time passed) for this member
  // and show the result prompt (only once per session — cleared on close)
  const [resultPromptChecked, setResultPromptChecked] = useState(false);
  React.useEffect(() => {
    if (resultPromptChecked) return;
    if (!user?.email || !allLeagueFixtures.length || !leagueTeams.length) return;

    const now = new Date();

    // For kiosk sessions, check by the kiosk member's email
    const checkEmail = kioskMember ? kioskMember.user_email : user.email;

    // Only consider teams belonging to leagues that still exist
    const leagueIds = new Set(leagues.map(l => l.id));
    const myTeams = leagueTeams.filter(t =>
      leagueIds.has(t.league_id) &&
      (t.captain_email === checkEmail || (t.players || []).includes(checkEmail))
    );

    if (!myTeams.length) {
      setResultPromptChecked(true);
      return;
    }

    const myTeamIds = new Set(myTeams.map(t => t.id));

    // Fixtures involving my teams with no confirmed result, whose rink booking
    // start time has passed (league start_time on the fixture date — same-day
    // fixtures only become promptable once the match is underway)
    const candidates = allLeagueFixtures.filter(f => {
      if (f.status === 'completed' || f.status === 'cancelled') return false;
      if (!(myTeamIds.has(f.home_team_id) || myTeamIds.has(f.away_team_id))) return false;
      const league = leagues.find(l => l.id === f.league_id);
      const startTime = league?.start_time || '00:00';
      return new Date(`${f.match_date}T${startTime}`) <= now;
    });

    if (!candidates.length) {
      setResultPromptChecked(true);
      return;
    }

    // Don't prompt if THIS user/kiosk member already submitted (pending or either conflict slot)
    const toPrompt = candidates.find(f => {
      const alreadySubmitted =
        f.pending_submitted_by_email === checkEmail ||
        f.conflict_first_submitted_by_email === checkEmail ||
        f.conflict_second_submitted_by_email === checkEmail;
      return !alreadySubmitted;
    });

    if (!toPrompt) {
      setResultPromptChecked(true);
      return;
    }

    const userTeam = myTeams.find(t => t.id === toPrompt.home_team_id || t.id === toPrompt.away_team_id);
    const homeTeam = leagueTeams.find(t => t.id === toPrompt.home_team_id);
    const awayTeam = leagueTeams.find(t => t.id === toPrompt.away_team_id);
    const league = leagues.find(l => l.id === toPrompt.league_id);

    setResultPrompt({ fixture: toPrompt, league, homeTeam, awayTeam, userTeamId: userTeam?.id });
    setResultPromptChecked(true);
  }, [user, allLeagueFixtures, leagueTeams, leagues, resultPromptChecked, kioskMember]);

  // Reset result prompt check when kiosk member changes so the new member gets prompted
  React.useEffect(() => {
    setResultPromptChecked(false);
    setResultPrompt(null);
  }, [kioskMember?.user_email]);

  const { data: bookingsFromDB = [], isLoading } = useQuery({
    queryKey: ['bookings', clubId, dateString],
    queryFn: async () => {
      const res = await base44.functions.invoke('listBookings', { clubId, date: dateString });
      return res.data.bookings || [];
    },
    enabled: !!clubId,
  });

  // Merge in tour bookings (non-persistent) if on tour date
  const isTourDate = dateString === TOUR_DATE_STRING;
  const bookings = isTourDate
    ? [
        ...bookingsFromDB,
        ...(tourBooking ? [tourBooking] : []),
        ...tourBookings2,
      ]
    : bookingsFromDB;

  // Indoor / outdoor greens: a club with both shows one green at a time
  const availableGreens = getGreenTypes(club);
  const activeGreen = availableGreens.includes(greenType) ? greenType : availableGreens[0];
  const greenBookings = isDualGreens(club)
    ? bookings.filter((b) => getBookingGreen(b, club) === activeGreen)
    : bookings;
  const cfgClub = withRinkConfig(club, activeGreen);

  const createBookingMutation = useMutation({
    mutationFn: async (bookingData) => {
      const res = await base44.functions.invoke('createBooking', bookingData);
      return res.data.booking;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
    onError: () => {
      toast.error('Failed to create booking. Please try again.');
    },
  });

  const isAdmin = membership?.role === 'admin' && membership?.status === 'approved';
  const isSteward = membership?.role === 'steward' && membership?.status === 'approved';
  const isPlatformAdmin = user?.role === 'admin';
  const isPrivileged = isAdmin || isSteward || isPlatformAdmin;

  const writeAuditLog = async (booking, action, details = '') => {
    if (!isPrivileged || !user) return;
    const performerName = user.first_name && user.surname
      ? `${user.first_name} ${user.surname}`
      : (user.full_name || user.email);
    await base44.entities.BookingAuditLog.create({
      club_id: clubId,
      booking_id: booking.id,
      action,
      performed_by_email: user.email,
      performed_by_name: performerName,
      performed_by_role: membership?.role,
      booking_rink: booking.rink_number,
      booking_date: booking.date,
      booking_start_time: booking.start_time,
      booking_end_time: booking.end_time,
      booker_name: booking.booker_name,
      booker_email: booking.booker_email,
      competition_type: booking.competition_type || '',
      details,
    });
  };

  const escapeHtml = (value = '') => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const buildBookingChangeContent = (booking, type, extraMessage = '') => {
    // Dual-green clubs name the green so the member knows which rink moved
    const greenLabel = isDualGreens(club) ? `${GREEN_LABELS[getBookingGreen(booking, club)]} ` : '';
    const messages = {
      moved: `Your booking on ${greenLabel}Rink ${booking.rink_number} at ${booking.start_time} on ${booking.date} has been moved by a club admin.${extraMessage}`,
      deleted: `Your booking on ${greenLabel}Rink ${booking.rink_number} at ${booking.start_time} on ${booking.date} has been cancelled by a club admin.`,
      swapped: `Your booking on ${greenLabel}Rink ${booking.rink_number} at ${booking.start_time} on ${booking.date} has been swapped with another booking by a club admin.${extraMessage}`,
    };
    const titles = { moved: 'Booking moved by admin', deleted: 'Booking cancelled by admin', swapped: 'Booking swapped by admin' };
    return { title: titles[type], message: messages[type] };
  };

  const sendBookingChangeEmail = async (booking, type, extraMessage = '', justification = '') => {
    if (!booking?.booker_email || booking.booker_email === user?.email) return;
    const { title, message } = buildBookingChangeContent(booking, type, extraMessage);
    const reasonHtml = justification.trim()
      ? `<p><strong>Reason:</strong> ${escapeHtml(justification.trim()).replace(/\r?\n/g, '<br>')}</p>`
      : '';
    await base44.integrations.Core.SendEmail({
      to: booking.booker_email,
      subject: title,
      body: `<p>Hi ${booking.booker_name},</p><p>${message}</p>${reasonHtml}<p>Please log in to the app to check your bookings.</p>`,
    });
  };

  const sendBookingChangeNotification = async (booking, type, extraMessage = '', options = {}) => {
    const { sendEmail = true, justification = '' } = options;
    if (!booking?.booker_email || booking.booker_email === user?.email) return;
    const { title, message } = buildBookingChangeContent(booking, type, extraMessage);
    const tasks = [
      base44.entities.Notification.create({
        user_email: booking.booker_email,
        type: 'booking_moved',
        title,
        message,
        related_id: booking.id,
        link_page: 'BookRink',
        link_params: `clubId=${clubId}`,
      }),
    ];
    if (sendEmail) tasks.push(sendBookingChangeEmail(booking, type, extraMessage, justification));
    await Promise.all(tasks);
  };

  const handleDeleteBooking = async (booking) => {
    // Tour bookings are in-memory only — just remove them locally
    if (booking.id?.startsWith('tour-')) {
      setTourBooking(null);
      setTourBookings2([]);
      setBookingDetailOpen(false);
      setSelectedBooking(null);
      return;
    }
    setDeletingBooking(true);
    try {
      const isOwnBooking = booking.booker_email === user?.email;
      if (isPrivileged) {
        // Admins/stewards hard-delete the booking so it's removed from DB and UI
        await base44.functions.invoke('manageBooking', { action: 'delete', clubId, id: booking.id });
      } else {
        // Regular members soft-cancel their own booking
        await base44.functions.invoke('updateClubData', { entity: 'Booking', action: 'cancel_own', clubId, id: booking.id });
      }
      // Force an immediate refetch and wait for it so the UI always updates
      await queryClient.refetchQueries({ queryKey: ['bookings'] });
      toast.success('Booking cancelled');
      setBookingDetailOpen(false);
      setSelectedBooking(null);
      // Fire notification + audit log in the background — don't let their failure block the UI
      Promise.all([
        isPrivileged && booking.booker_email !== user?.email
          ? sendBookingChangeNotification(booking, 'deleted').catch(() => {})
          : Promise.resolve(),
        writeAuditLog(booking, 'cancelled').catch(() => {}),
      ]);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to cancel booking');
    } finally {
      setDeletingBooking(false);
    }
  };

  const handleUpdateBookingDetails = async (updates) => {
    if (!selectedBooking) return;
    // Tour bookings are in-memory only — just update them locally
    if (selectedBooking.id?.startsWith('tour-')) {
      setSelectedBooking(prev => ({ ...prev, ...updates }));
      setEditBookingOpen(false);
      return;
    }
    setSavingBookingDetails(true);
    try {
      await base44.functions.invoke('updateClubData', {
        entity: 'Booking',
        action: 'update_own_details',
        clubId,
        id: selectedBooking.id,
        data: updates,
      });
      setSelectedBooking(prev => ({ ...prev, ...updates }));
      await queryClient.refetchQueries({ queryKey: ['bookings'] });
      toast.success('Booking updated');
      setEditBookingOpen(false);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to update booking');
    } finally {
      setSavingBookingDetails(false);
    }
  };

  const handleTourMoveBooking = (booking, newRink, newStartTime) => {
    if (booking.id !== 'tour-booking') return;
    const newEndTime = endTimeForStart(club, activeGreen, newStartTime);
    setTourBooking(prev => prev ? { ...prev, rink_number: newRink, start_time: newStartTime, end_time: newEndTime } : prev);
    setTourStep(6); // next: move confirmation
  };

  const handleMoveBooking = async (booking, newRink, newStartTime) => {
    // Intercept tour move — only allow dropping onto Rink 2 (any first slot)
    if (tourStep === 5 && booking.id === 'tour-booking') {
      if (newRink === 2) {
        handleTourMoveBooking(booking, newRink, newStartTime);
      }
      return;
    }
    // End time comes from the green's own session settings
    const newEndTime = endTimeForStart(club, getBookingGreen(booking, club), newStartTime);

    // Keep the original values — the optimistic cache update below changes the cached copy
    const originalBooking = { ...booking };

    // Optimistic update — reflect the move immediately in the UI
    queryClient.setQueryData(['bookings', clubId, dateString], (old) =>
      old ? old.map(b => b.id === booking.id ? { ...b, rink_number: newRink, start_time: newStartTime, end_time: newEndTime } : b) : old
    );

    await base44.functions.invoke('updateClubData', { entity: 'Booking', action: 'update', clubId, id: booking.id, data: { rink_number: newRink, start_time: newStartTime, end_time: newEndTime, green_type: getBookingGreen(booking, club) } });

    const shouldOfferEmail = isPrivileged && !!booking.booker_email && booking.booker_email !== user?.email;

    queryClient.invalidateQueries({ queryKey: ['bookings'] });
    toast.success(`Booking moved to Rink ${newRink} at ${newStartTime}`);

    // Ask the admin whether to email the member — nothing is sent unless they confirm
    if (shouldOfferEmail) {
      setPendingMove({ booking: originalBooking, newRink, newStartTime });
    }

    // In-app notification + audit log run in the background so a slow or failed
    // write can never hold up the prompt
    if (isPrivileged && booking.booker_email !== user?.email) {
      sendBookingChangeNotification(
        originalBooking, 'moved',
        ` It has been moved to Rink ${newRink} at ${newStartTime}.`,
        { sendEmail: false }
      ).catch(() => {});
    }
    writeAuditLog(originalBooking, 'moved', `Moved to Rink ${newRink} at ${newStartTime}`).catch(() => {});
  };

  const handleSendMoveEmail = async (justification) => {
    if (!pendingMove) return;
    const { booking: movedBooking, newRink, newStartTime } = pendingMove;
    setSendingMoveEmail(true);
    try {
      await sendBookingChangeEmail(
        movedBooking, 'moved',
        ` It has been moved to Rink ${newRink} at ${newStartTime}.`,
        justification
      );
      writeAuditLog(movedBooking, 'moved', `Emailed ${movedBooking.booker_name} with reason: ${justification}`).catch(() => {});
      toast.success(`Email sent to ${movedBooking.booker_name}`);
      setPendingMove(null);
    } catch (err) {
      toast.error(err?.message || 'Could not send the email');
    } finally {
      setSendingMoveEmail(false);
    }
  };

  const handleSwapBookings = async (bookingA, bookingB) => {
    // Optimistic update — reflect swap immediately in the UI
    queryClient.setQueryData(['bookings', clubId, dateString], (old) =>
      old ? old.map(b => {
        if (b.id === bookingA.id) return { ...b, rink_number: bookingB.rink_number, start_time: bookingB.start_time, end_time: bookingB.end_time };
        if (b.id === bookingB.id) return { ...b, rink_number: bookingA.rink_number, start_time: bookingA.start_time, end_time: bookingA.end_time };
        return b;
      }) : old
    );
    // Swap rink + time of two bookings
    await Promise.all([
      base44.functions.invoke('updateClubData', { entity: 'Booking', action: 'update', clubId, id: bookingA.id, data: { rink_number: bookingB.rink_number, start_time: bookingB.start_time, end_time: bookingB.end_time } }),
      base44.functions.invoke('updateClubData', { entity: 'Booking', action: 'update', clubId, id: bookingB.id, data: { rink_number: bookingA.rink_number, start_time: bookingA.start_time, end_time: bookingA.end_time } }),
    ]);

    // Notify both owners
    await Promise.all([
      sendBookingChangeNotification(bookingA, 'swapped', ` It has been swapped to Rink ${bookingB.rink_number} at ${bookingB.start_time}.`),
      sendBookingChangeNotification(bookingB, 'swapped', ` It has been swapped to Rink ${bookingA.rink_number} at ${bookingA.start_time}.`),
    ]);

    await Promise.all([
      writeAuditLog(bookingA, 'swapped', `Swapped with ${bookingB.booker_name} (Rink ${bookingB.rink_number} at ${bookingB.start_time})`),
      writeAuditLog(bookingB, 'swapped', `Swapped with ${bookingA.booker_name} (Rink ${bookingA.rink_number} at ${bookingA.start_time})`),
    ]);

    queryClient.invalidateQueries({ queryKey: ['bookings'] });
    toast.success('Bookings swapped');
  };

  const handleJoinRollup = async (booking) => {
    if (!user || joiningRollup) return;
    setJoiningRollup(true);
    const joinRes = await base44.functions.invoke('updateClubData', { entity: 'Booking', action: 'join_rollup', clubId, id: booking.id });
    const updatedMembers = joinRes.data.rollup_members || booking.rollup_members || [];

    // Notify the original booker
    if (booking.booker_email && booking.booker_email !== user.email) {
      const joiningNames = updatedMembers
        .filter(m => m.email !== booking.booker_email)
        .map(m => m.name)
        .join(', ');
      await base44.entities.Notification.create({
        user_email: booking.booker_email,
        type: 'booking_accepted',
        title: 'Someone joined your Roll-up!',
        message: `${joiningNames} ${updatedMembers.filter(m => m.email !== booking.booker_email).length === 1 ? 'has' : 'have'} joined your roll-up on Rink ${booking.rink_number} at ${booking.start_time} on ${booking.date}.`,
        related_id: booking.id,
        link_page: 'BookRink',
        link_params: `clubId=${clubId}`,
      });
    }

    queryClient.invalidateQueries({ queryKey: ['bookings'] });
    toast.success("You've joined the roll-up!");
    setSelectedBooking(prev => prev ? { ...prev, rollup_members: updatedMembers } : prev);
    setJoiningRollup(false);
  };

  const handleLeaveRollup = async (booking) => {
    if (!user || joiningRollup) return;
    setJoiningRollup(true);
    try {
      const leaveRes = await base44.functions.invoke('updateClubData', { entity: 'Booking', action: 'leave_rollup', clubId, id: booking.id });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      toast.success("You've left the roll-up");
      setSelectedBooking(prev => prev ? { ...prev, rollup_members: leaveRes.data.rollup_members } : prev);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to leave roll-up');
    } finally {
      setJoiningRollup(false);
    }
  };

  const handleConfirmBooking = async (notes, competitionType, competitionOther, rollupMembers = [], bookingFormat = '') => {
    if (!user || selectedSlots.length === 0 || !clubId) return;

    const status = club?.auto_approve_bookings ? 'approved' : 'pending';
    // For kiosk sessions, use the kiosk member's identity for booking
    const bookerEmail = effectiveEmail;
    const bookerName = kioskMember
      ? kioskMember.name
      : (user.first_name && user.surname
        ? `${user.first_name} ${user.surname}`
        : (user.full_name || user.email));

    // Sort slots by index
    const sortedSlots = [...selectedSlots].sort((a, b) => a.slotIndex - b.slotIndex);
    
    // Create a booking for each slot
    const bookingPromises = sortedSlots.map(slotData => 
      createBookingMutation.mutateAsync({
        club_id: clubId,
        rink_number: slotData.rink,
        green_type: activeGreen,
        date: dateString,
        start_time: slotData.slot.start,
        end_time: slotData.slot.end,
        status,
        competition_type: competitionType,
        competition_other: competitionType === 'Other' ? competitionOther : '',
        booking_format: bookingFormat || null,
        booker_name: bookerName,
        booker_email: bookerEmail,
        notes: notes || '',
        rollup_members: competitionType === 'Roll-up' ? rollupMembers : [],
      })
    );

    await Promise.all(bookingPromises);
    
    setModalOpen(false);
    setSelectedSlots([]);
    
    const message = status === 'approved' 
      ? `${sortedSlots.length} booking(s) confirmed!` 
      : `${sortedSlots.length} booking request(s) submitted! Awaiting approval.`;
    toast.success(message);
  };

  const handleBookSelected = () => {
    if (selectedSlots.length === 0) return;

    // Step 2: open single-session tour booking modal
    if (tourStep === 2) {
      setTourModalSubStep('select');
      setTourModalOpen(true);
      setTourStep(3);
      return;
    }

    // Step 10: open double-session tour booking modal
    if (tourStep === 10) {
      setTourModalSubStep('select');
      setTourModal2Open(true);
      setTourStep(11);
      return;
    }

    // Validate booking is not in the past
    const now = new Date();
    const sortedSlots = [...selectedSlots].sort((a, b) => a.slotIndex - b.slotIndex);
    const firstSlot = sortedSlots[0];
    
    const bookingDateTime = new Date(selectedDate);
    const [hours, minutes] = firstSlot.slot.end.split(':');
    bookingDateTime.setHours(parseInt(hours), parseInt(minutes), 0, 0);
    
    if (bookingDateTime <= now) {
      setPastDateErrorOpen(true);
      return;
    }
    
    setModalOpen(true);
  };

  // Handle tour booking modal confirm (step 2 - single session)
  const handleTourBookingConfirm = (competitionType) => {
    const bookerName = user?.first_name && user?.surname
      ? `${user.first_name} ${user.surname}`
      : (user?.full_name || user?.email || 'You');
    const slot = selectedSlots[0];
    const tempBooking = {
      id: 'tour-booking',
      club_id: clubId,
      rink_number: slot.rink,
      green_type: activeGreen,
      date: TOUR_DATE_STRING,
      start_time: slot.slot.start,
      end_time: slot.slot.end,
      status: 'approved',
      competition_type: competitionType,
      booker_name: bookerName,
      booker_email: user?.email,
      notes: '',
      rollup_members: [],
    };
    setTourBooking(tempBooking);
    setTourModalOpen(false);
    setSelectedSlots([]);
    setTourStep(5); // advance to "drag booking" step
  };

  // Handle tour booking modal confirm (step 8 - double session)
  const handleTourBookingConfirm2 = () => {
    const bookerName = user?.first_name && user?.surname
      ? `${user.first_name} ${user.surname}`
      : (user?.full_name || user?.email || 'You');
    const sortedSlots = [...selectedSlots].sort((a, b) => a.slotIndex - b.slotIndex);
    const newBookings = sortedSlots.map((s, i) => ({
      id: `tour-booking-double-${i}`,
      club_id: clubId,
      rink_number: s.rink,
      green_type: activeGreen,
      date: TOUR_DATE_STRING,
      start_time: s.slot.start,
      end_time: s.slot.end,
      status: 'approved',
      competition_type: 'Club',
      booker_name: bookerName,
      booker_email: user?.email,
      notes: '',
      rollup_members: [],
    }));
    setTourBookings2(newBookings);
    setTourModal2Open(false);
    setSelectedSlots([]);
    setTourStep(12); // advance to "navigate to My Bookings"
  };

  // Start a deferred tour (after welcome modal is closed without clicking "Take the Tour")
  const startDeferredTour = async () => {
    if (!user) return;
    const pausedStep = getTourPausedStep();
    if (pausedStep !== null && !(await hasTourBeenDismissed(user))) {
      setShowResumeTour(true);
      return;
    }
    if (isTourEnabled() && !(await hasTourBeenDismissed(user))) {
      setTourStep(0);
    }
  };

  // Onboarding modal handlers
  const handleOnboardingClose = () => {
    setShowOnboarding(false);
    startDeferredTour();
  };

  const handleOnboardingDismissSession = () => {
    if (clubId) sessionStorage.setItem('bowlstime_onboarding_dismissed_session_' + clubId, 'true');
    setShowOnboarding(false);
    startDeferredTour();
  };

  const handleOnboardingTakeTour = async () => {
    setShowOnboarding(false);
    await base44.auth.updateMe({ tour_completed: false });
    setTourBooking(null);
    setTourBookings2([]);
    setTourModalOpen(false);
    setTourModal2Open(false);
    setSelectedSlots([]);
    setSelectedDate(TOUR_DATE);
    setTourStep(0);
  };

  const handleBulkBooking = async (bulkData) => {
    if (!user || !clubId || !club) return;

    // Close the modal straight away — progress is reported by toasts
    setBulkModalOpen(false);

    const status = club?.auto_approve_bookings ? 'approved' : 'pending';
    const bookerName = user.first_name && user.surname 
      ? `${user.first_name} ${user.surname}` 
      : (user.full_name || user.email);

    // Generate time slots between start and end time
    const slots = [];
    if (club.use_custom_sessions && club.custom_sessions?.length > 0) {
      const timeToMins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
      const startMins = timeToMins(bulkData.startTime);
      const endMins = timeToMins(bulkData.endTime);
      for (const session of club.custom_sessions) {
        const sStart = timeToMins(session.start);
        const sEnd = timeToMins(session.end);
        if (sStart >= startMins && sEnd <= endMins) {
          slots.push({ start_time: session.start, end_time: session.end });
        }
      }
    } else {
      const sessionDuration = club.session_duration || 2;
      const [startHour, startMin] = bulkData.startTime.split(':').map(Number);
      const [endHour, endMin] = bulkData.endTime.split(':').map(Number);
      let currentHour = startHour;
      let currentMin = startMin;
      while (currentHour < endHour || (currentHour === endHour && currentMin < endMin)) {
        const nextHour = currentHour + sessionDuration;
        const nextMin = currentMin;
        if (nextHour > endHour || (nextHour === endHour && nextMin > endMin)) break;
        const slotStart = `${String(currentHour).padStart(2, '0')}:${String(currentMin).padStart(2, '0')}`;
        const slotEnd = `${String(nextHour).padStart(2, '0')}:${String(nextMin).padStart(2, '0')}`;
        slots.push({ start_time: slotStart, end_time: slotEnd });
        currentHour = nextHour;
        currentMin = nextMin;
      }
    }

    // Use provided dates array (supports recurrence) or fall back to single date
    const dates = bulkData.dates || [selectedDate];

    // Build flat list of all bookings to create
    const bookingPayloads = [];
    for (const bookingDate of dates) {
      const bookingDateStr = format(bookingDate, 'yyyy-MM-dd');
      for (const rinkNumber of bulkData.rinks) {
        for (const slot of slots) {
          bookingPayloads.push({
            club_id: clubId,
            rink_number: rinkNumber,
            green_type: activeGreen,
            date: bookingDateStr,
            start_time: slot.start_time,
            end_time: slot.end_time,
            status,
            competition_type: bulkData.competitionType,
            competition_other: bulkData.competitionType === 'Other' ? bulkData.competitionOther : '',
            booker_name: bookerName,
            booker_email: user.email,
            notes: bulkData.notes || '',
          });
        }
      }
    }

    // Create each booking independently so one failure (e.g. a clash or a rate
    // limit) doesn't abort the rest of the batch. Sent in small waves to
    // avoid tripping rate limits.
    const BATCH_SIZE = 100;
    const CONCURRENCY = 4;
    const createdBookings = [];
    const failedBookings = [];
    const invokeOne = async (payload) => {
      try {
        const res = await base44.functions.invoke('createBooking', payload);
        return { ok: true, booking: res.data.booking };
      } catch (err) {
        const error = typeof err === 'string'
          ? err
          : (err?.response?.data?.error || err?.data?.error || err?.message || 'Unknown error');
        return { ok: false, payload, error };
      }
    };
    for (let i = 0; i < bookingPayloads.length; i += BATCH_SIZE) {
      if (i > 0) {
        toast.info(`Pausing 60s to avoid rate limits… (${i}/${bookingPayloads.length} processed)`);
        await new Promise(resolve => setTimeout(resolve, 60000));
      }
      const batch = bookingPayloads.slice(i, i + BATCH_SIZE);
      for (let j = 0; j < batch.length; j += CONCURRENCY) {
        const results = await Promise.all(batch.slice(j, j + CONCURRENCY).map(invokeOne));
        for (const result of results) {
          if (result.ok) createdBookings.push(result.booking);
          else failedBookings.push(result);
        }
      }
    }

    if (isPrivileged) {
      const auditMsg = `Bulk booking: ${bulkData.rinks.length} rink(s), ${slots.length} session(s), ${dates.length} date(s), type: ${bulkData.competitionType || 'N/A'}`;
      for (let i = 0; i < createdBookings.length; i += BATCH_SIZE) {
        if (i > 0) await new Promise(resolve => setTimeout(resolve, 60000));
        const batch = createdBookings.slice(i, i + BATCH_SIZE);
        await Promise.all(batch.map(created => writeAuditLog(created, 'bulk_booked', auditMsg)));
      }
    }
    
    queryClient.invalidateQueries({ queryKey: ['bookings'] });

    if (createdBookings.length > 0) {
      const message = status === 'approved'
        ? `${createdBookings.length} booking(s) created across ${dates.length} date(s)!`
        : `${createdBookings.length} booking request(s) submitted! Awaiting approval.`;
      toast.success(message);
    }
    if (failedBookings.length > 0) {
      const details = failedBookings
        .slice(0, 5)
        .map(f => `Rink ${f.payload.rink_number} on ${f.payload.date} ${f.payload.start_time}–${f.payload.end_time}: ${f.error}`)
        .join(' • ');
      toast.warning(
        `${failedBookings.length} booking(s) could not be created`,
        {
          description: details + (failedBookings.length > 5 ? ` • …and ${failedBookings.length - 5} more` : ''),
          duration: 10000,
        }
      );
    }
  };

  const handleCopyBooking = async (booking, newRink, newStartTime) => {
    const newEndTime = endTimeForStart(club, getBookingGreen(booking, club), newStartTime);

    await base44.functions.invoke('createBooking', {
      club_id: booking.club_id,
      rink_number: newRink,
      green_type: getBookingGreen(booking, club),
      date: dateString,
      start_time: newStartTime,
      end_time: newEndTime,
      competition_type: booking.competition_type,
      competition_other: booking.competition_other || '',
      booking_format: booking.booking_format || null,
      booker_name: booking.booker_name,
      booker_email: booking.booker_email,
      notes: booking.notes || '',
      rollup_members: booking.rollup_members || [],
    });

    await writeAuditLog(
      { ...booking, rink_number: newRink, start_time: newStartTime, end_time: newEndTime },
      'copied',
      `Copied from Rink ${booking.rink_number} at ${booking.start_time} to Rink ${newRink} at ${newStartTime}`
    );
    queryClient.invalidateQueries({ queryKey: ['bookings'] });
    toast.success(`Booking copied to Rink ${newRink} at ${newStartTime}`);
  };

  // Clear selection when date changes
  useEffect(() => {
    setSelectedSlots([]);
    setBulkDeleteSelected([]);
    setBulkDeleteMode(false);
    setCopyMode(false);
  }, [dateString]);

  const handleBulkDeleteConfirm = async () => {
    if (bulkDeleteSelected.length === 0) return;
    setBulkDeleting(true);
    const bookingIds = bulkDeleteSelected;
    const bookingRecords = bookingIds.map(bid => bookings.find(b => b.id === bid)).filter(Boolean);
    try {
      await base44.functions.invoke('manageBooking', { action: 'bulk_cancel', clubId, ids: bookingIds });
      // Force an immediate refetch and wait for it so the UI always updates
      await queryClient.refetchQueries({ queryKey: ['bookings'] });
      toast.success(`${bulkDeleteSelected.length} booking(s) cancelled`);
      setBulkDeleteSelected([]);
      setBulkDeleteMode(false);
      // Fire notifications + audit logs in the background
      Promise.all(bookingRecords.map(booking =>
        Promise.all([
          booking.booker_email !== user?.email
            ? sendBookingChangeNotification(booking, 'deleted').catch(() => {})
            : Promise.resolve(),
          writeAuditLog(booking, 'bulk_deleted', `Bulk cancelled (${bookingIds.length} bookings in batch)`).catch(() => {}),
        ])
      ));
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to bulk cancel bookings');
    } finally {
      setBulkDeleting(false);
    }
  };

  const toggleBulkDeleteBooking = (bookingId) => {
    setBulkDeleteSelected(prev =>
      prev.includes(bookingId) ? prev.filter(id => id !== bookingId) : [...prev, bookingId]
    );
  };

  // Fetch all members for kiosk lookup (only needed when kiosk mode active)
  const { data: allMembers = [] } = useQuery({
    queryKey: ['allMembersKiosk', clubId],
    queryFn: () => base44.entities.ClubMembership.filter({ club_id: clubId, status: 'approved' }),
    enabled: !!clubId && !!club?.kiosk_mode_enabled,
  });

  // Determine if the logged-in user is the kiosk account
  const isKioskAccount = !!club?.kiosk_mode_enabled && !!club?.kiosk_account_email && user?.email === club.kiosk_account_email;

  // Effective user email (kiosk member or real user)
  const effectiveEmail = isKioskAccount && kioskMember ? kioskMember.user_email : user?.email;

  if (!clubId || membershipLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 p-6">
        <div className="max-w-7xl mx-auto">
          <Skeleton className="h-12 w-64 mb-4" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    );
  }

  // Kiosk login screen
  if (isKioskAccount && !kioskMember) {
    return (
      <KioskLogin
        club={club}
        members={allMembers}
        onLogin={(member) => setKioskMember(member)}
      />
    );
  }

  const bookRinkContent = (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
      <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-12 py-8">
        <motion.div
          initial={{ opacity: 0}}
          animate={{ opacity: 1}}
          className="mb-8"
        >
          <div className="flex items-center gap-2 mb-2">
            <h1 className="text-3xl sm:text-4xl font-bold text-gray-900">
              Book a Rink
            </h1>
            <InfoTooltip content="Click an available slot to select it. You can select multiple consecutive slots on the same rink for a longer session. Booked slots can be clicked to view booking details. Once happy with your selection, press 'Book Slots' to confirm." />
            {tourStep < 0 && (
              <Button
                variant="outline"
                size="sm"
                className="ml-2 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                onClick={async () => {
                  await base44.auth.updateMe({ tour_completed: false });
                  setTourBooking(null);
                  setTourBookings2([]);
                  setTourModalOpen(false);
                  setTourModal2Open(false);
                  setSelectedSlots([]);
                  setSelectedDate(TOUR_DATE);
                  setTourStep(0);
                }}
              >
                <PlayCircle className="w-4 h-4 mr-1" />
                Take the Tour
              </Button>
            )}
          </div>
         <p className="text-gray-600">
  <span className="text-lg sm:text-xl font-semibold text-gray-900">
    {club?.name}
  </span>
  <span className="mx-1">•</span>
  Select an available slot to easily book a rink. 
</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0}}
          animate={{ opacity: 1}}
          transition={{ delay: 0.1 }}
        >
          <Card className="shadow-lg border-0">
            <CardHeader className="border-b bg-white/50">
<div className="w-full md:w-fit">
  <GreenSelector
    greens={availableGreens}
    value={activeGreen}
    onChange={(green) => { setGreenType(green); setSelectedSlots([]); }}
    className="mb-3"
  />
</div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <DateSelector 
                  selectedDate={selectedDate} 
                  onDateChange={setSelectedDate}
                  allowPast={isPrivileged}
                />
                <div className="flex gap-2 flex-wrap">
                  {isPrivileged && (
                    <>
                      <DailyBookingsSummary
                        clubId={clubId}
                        selectedDate={selectedDate}
                        bookings={bookingsFromDB}
                        club={club}
                      />
                      <Button 
                        onClick={() => setBulkModalOpen(true)}
                        variant="outline"
                        className="border-emerald-600 text-emerald-600 hover:bg-emerald-50"
                        disabled={bulkDeleteMode}
                      >
                        <CalendarRange className="w-4 h-4 mr-2" />
                        Bulk Booking
                      </Button>
                      {!copyMode && (
                        <Button
                          onClick={() => { setCopyMode(true); setBulkDeleteMode(false); setBulkDeleteSelected([]); setSelectedSlots([]); }}
                          variant="outline"
                          className="border-purple-500 text-purple-600 hover:bg-purple-50"
                          disabled={bulkDeleteMode}
                        >
                          <Copy className="w-4 h-4 mr-2" />
                          Copy Mode
                        </Button>
                      )}
                      {copyMode && (
                        <Button variant="outline" className="border-purple-500 text-purple-600" onClick={() => setCopyMode(false)}>
                          Exit Copy Mode
                        </Button>
                      )}
                      {!bulkDeleteMode && !copyMode && (
                        <Button
                          onClick={() => { setBulkDeleteMode(true); setBulkDeleteSelected([]); setSelectedSlots([]); }}
                          variant="outline"
                          className="border-red-500 text-red-600 hover:bg-red-50"
                        >
                          <CalendarRange className="w-4 h-4 mr-2" />
                          Bulk Delete
                        </Button>
                      )}
                      {bulkDeleteMode && (
                        <>
                          <Button
                            onClick={handleBulkDeleteConfirm}
                            disabled={bulkDeleteSelected.length === 0 || bulkDeleting}
                            className="bg-red-600 hover:bg-red-700 text-white"
                          >
                            {bulkDeleting ? <><CalendarRange className="w-4 h-4 mr-2 animate-spin" />Deleting...</> : `Confirm Delete (${bulkDeleteSelected.length})`}
                          </Button>
                          <Button variant="outline" onClick={() => { setBulkDeleteMode(false); setBulkDeleteSelected([]); }}>
                            Cancel
                          </Button>
                        </>
                      )}
                    </>
                  )}
                  {!bulkDeleteMode && selectedSlots.length > 0 && (
                    <Button 
                      ref={tourBookBtnRef}
                      onClick={handleBookSelected}
                      className="bg-emerald-600 hover:bg-emerald-700"
                    >
                      Book {selectedSlots.length} Slot{selectedSlots.length > 1 ? 's' : ''}
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              {isLoading ? (
                <div className="space-y-4">
                  {[...Array(5)].map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full" />
                  ))}
                </div>
              ) : (
                <TimeSlotGrid
                  bookings={greenBookings}
                  selectedDate={selectedDate}
                  currentUserEmail={effectiveEmail}
                  club={cfgClub}
                  selectedSlots={selectedSlots}
                  onMultiSlotSelect={(slots) => {
                    // Step 1: only allow clicking Rink 1 first slot → advance to step 2
                    if (tourStep === 1) {
                      const ok = slots.some(s => s.rink === 1 && s.slotIndex === 0);
                      if (ok) { setSelectedSlots(slots); setTourStep(2); }
                      return;
                    }
                    // Steps 2–4: booking modal flow, block slot changes
                    if (tourStep >= 2 && tourStep <= 4) return;
                    // Steps 5–8: drag/view/cancel flow, block slot changes
                    if (tourStep >= 5 && tourStep <= 8) return;
                    // Step 9: only allow Rink 1 first two slots
                    if (tourStep === 9) {
                      const valid = slots.filter(s => s.rink === 1 && (s.slotIndex === 0 || s.slotIndex === 1));
                      setSelectedSlots(valid);
                      if (valid.length === 2) setTourStep(10);
                      return;
                    }
                    // Steps 10–12: block
                    if (tourStep >= 10 && tourStep <= 12) return;
                    setSelectedSlots(slots);
                  }}
                  onBookingClick={(booking) => {
                    // Steps 1–6: block booking clicks (drag/modal flow)
                    if (tourStep >= 1 && tourStep <= 6) return;
                    // Step 7: only allow clicking the tour booking
                    if (tourStep === 7) {
                      if (booking.id === 'tour-booking') {
                        setSelectedBooking(booking);
                        setBookingDetailOpen(true);
                        setTourStep(8);
                      }
                      return;
                    }
                    // Steps 8–12: block
                    if (tourStep >= 8 && tourStep <= 12) return;
                    setSelectedBooking(booking);
                    setBookingDetailOpen(true);
                  }}
                  onJoinRollup={handleJoinRollup}
                  onLeaveRollup={handleLeaveRollup}
                  joinLoading={joiningRollup}
                  isAdmin={isAdmin}
                  onMoveBooking={handleMoveBooking}
                  onSwapBookings={tourStep >= 1 && tourStep <= 12 ? undefined : handleSwapBookings}
                  leagueFixtures={leagueFixtures}
                  leagueTeams={leagueTeams}
                  leagues={leagues}
                  bulkDeleteMode={bulkDeleteMode}
                  bulkDeleteSelected={bulkDeleteSelected}
                  onToggleBulkDelete={toggleBulkDeleteBooking}
                  copyMode={copyMode}
                  onCopyBooking={handleCopyBooking}
                  tourSlot1Ref={tourSlot1Ref}
                  tourSlot2Ref={tourSlot2Ref}
                  tourSlot1_10Ref={tourSlot1_10Ref}
                  tourBookingCellRef={tourBookingCellRef}
                />
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="mt-6 flex flex-wrap gap-4 text-sm text-gray-600"
        >
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-white border-2 border-emerald-200" />
            <span>Available</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-emerald-100 border-2 border-emerald-500" />
            <span>Selected</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-amber-100 border-2 border-amber-300" />
            <span>Pending</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-emerald-500" />
            <span>Approved</span>
          </div>
        </motion.div>

        {/* Floating Book Slots button */}
        {!bulkDeleteMode && selectedSlots.length > 0 && (
          <div className={`fixed left-6 z-40 ${tourStep >= 0 ? 'bottom-64 sm:bottom-6' : 'bottom-6'}`}>
            <Button
              ref={[2, 10].includes(tourStep) ? tourBookBtnRef : null}
              onClick={handleBookSelected}
              className="bg-emerald-600 hover:bg-emerald-700 shadow-lg rounded-full px-5 py-3 h-auto text-base font-semibold"
            >
              Book {selectedSlots.length} Slot{selectedSlots.length > 1 ? 's' : ''}
            </Button>
          </div>
        )}

        <BookingModal
          open={modalOpen}
          onClose={() => {
            setModalOpen(false);
          }}
          selectedSlots={selectedSlots}
          selectedDate={selectedDate}
          onConfirm={handleConfirmBooking}
          isLoading={createBookingMutation.isPending}
          club={club}
          members={members}
          currentUserEmail={effectiveEmail}
        />

        <BulkBookingModal
          open={bulkModalOpen}
          onClose={() => setBulkModalOpen(false)}
          selectedDate={selectedDate}
          club={cfgClub}
          onConfirm={handleBulkBooking}
          isLoading={createBookingMutation.isPending}
        />

        {/* Past Date Error Modal */}
        <Dialog open={pastDateErrorOpen} onOpenChange={setPastDateErrorOpen}>
          <DialogContent className="sm:max-w-md mx-4 sm:mx-auto">
            <DialogHeader>
              <DialogTitle>Error</DialogTitle>
            </DialogHeader>
            <div className="py-4">
              <p className="text-gray-700">The selected time is in the past and cannot be booked.</p>
            </div>
            <DialogFooter>
              <Button onClick={() => setPastDateErrorOpen(false)} className="bg-emerald-600 hover:bg-emerald-700">
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <BookingDetailModal
          booking={selectedBooking}
          open={bookingDetailOpen}
          onClose={() => {
            setBookingDetailOpen(false);
            setSelectedBooking(null);
          }}
          currentUserEmail={effectiveEmail}
          onJoinRollup={handleJoinRollup}
          joinLoading={joiningRollup}
          club={cfgClub}
          onDelete={handleDeleteBooking}
          deleteLoading={deletingBooking}
          isPrivileged={isPrivileged}
          cancelBtnRef={tourStep === 8 ? tourCancelBtnRef : undefined}
          onEdit={() => setEditBookingOpen(true)}
        />

        <EditBookingDetailsModal
          open={editBookingOpen}
          onClose={() => setEditBookingOpen(false)}
          booking={selectedBooking}
          club={cfgClub}
          onSave={handleUpdateBookingDetails}
          isLoading={savingBookingDetails}
        />

        {/* Ask before emailing the member about a drag-and-drop move */}
        <MoveJustificationDialog
          open={!!pendingMove}
          booking={pendingMove?.booking}
          newRink={pendingMove?.newRink}
          newStartTime={pendingMove?.newStartTime}
          onSend={handleSendMoveEmail}
          onSkip={() => setPendingMove(null)}
          isSending={sendingMoveEmail}
        />

        {/* Tour Booking Modals */}
        <TourBookingModal
          open={tourModalOpen}
          selectedSlots={selectedSlots}
          selectedDate={selectedDate}
          onConfirm={handleTourBookingConfirm}
          club={club}
          tourSubStep={tourModalSubStep}
          onSubStepChange={setTourModalSubStep}
        />
        <TourBookingModal
          open={tourModal2Open}
          selectedSlots={selectedSlots}
          selectedDate={selectedDate}
          onConfirm={handleTourBookingConfirm2}
          club={club}
          tourSubStep={tourModalSubStep}
          onSubStepChange={setTourModalSubStep}
        />

        {/* Resume Tour Modal */}
        {showResumeTour && (
          <ResumeTourModal
            onResume={() => {
              const pausedStep = getTourPausedStep();
              clearTourPause();
              setShowResumeTour(false);
              // Navigate to Selection page for step 16+
              if (pausedStep !== null && pausedStep >= 16 && pausedStep <= 20) {
                pauseTour(pausedStep);
                navigate(createPageUrl('Selection') + `?clubId=${clubId}`);
              } else if (pausedStep !== null) {
                setTourStep(pausedStep);
              }
            }}
            onDecline={async () => {
              await dismissTour();
              clearTourPause();
              setShowResumeTour(false);
            }}
          />
        )}

        {/* League Result Prompt */}
        {resultPrompt && (
          <LeagueResultModal
            fixture={resultPrompt.fixture}
            league={resultPrompt.league}
            homeTeam={resultPrompt.homeTeam}
            awayTeam={resultPrompt.awayTeam}
            userTeamId={resultPrompt.userTeamId}
            userEmail={user?.email}
            clubId={clubId}
            onClose={() => setResultPrompt(null)}
            submitterEmail={kioskMember ? kioskMember.user_email : undefined}
            submitterName={kioskMember ? kioskMember.name : undefined}
          />
        )}

        {/* Onboarding Modal */}
        <OnboardingModal
          open={showOnboarding}
          clubId={clubId}
          completedItems={club?.onboarding_completed_items || []}
          onClose={handleOnboardingClose}
          onDismissSession={handleOnboardingDismissSession}
          onTakeTour={handleOnboardingTakeTour}
        />

        {/* New User Tour */}
        {tourStep >= 0 && (
          <NewUserTour
            step={tourStep}
            setStep={setTourStep}
            hasSlotSelected={selectedSlots.length > 0}
            onDismiss={() => {
              setTourStep(-1);
              setTourBooking(null);
              setTourBookings2([]);
              setTourModalOpen(false);
              setTourModal2Open(false);
              setSelectedSlots([]);
              setSelectedDate(startOfToday());
            }}
            onComplete={() => {
              setTourStep(-1);
              setTourBooking(null);
              setTourBookings2([]);
              setTourModalOpen(false);
              setTourModal2Open(false);
              setSelectedSlots([]);
              setSelectedDate(startOfToday());
            }}
            onTourDateChange={(date) => setSelectedDate(date)}
            slot1Ref={tourSlot1Ref}
            slot2Ref={tourSlot2Ref}
            slot1_10Ref={tourSlot1_10Ref}
            tourBookingRef={tourBookingCellRef}
            bookingDetailCancelRef={tourCancelBtnRef}
            bookButtonRef={tourBookBtnRef}
            tourModalSubStep={tourModalSubStep}
            setTourModalSubStep={setTourModalSubStep}
          />
        )}
      </div>
    </div>
  );

  if (isKioskAccount && kioskMember) {
    return (
      <KioskSessionWrapper
        kioskMember={kioskMember}
        onLogout={() => setKioskMember(null)}
      >
        {bookRinkContent}
      </KioskSessionWrapper>
    );
  }

  return bookRinkContent;
}