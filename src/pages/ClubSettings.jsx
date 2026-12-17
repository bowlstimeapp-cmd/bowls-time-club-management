import React, { useState, useEffect, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Settings, Loader2, Save, ShieldAlert, ShieldCheck, Users, Upload, Image, Trophy,
  Plus, Pencil, Trash2, CreditCard, Tv, DoorOpen, Key, RefreshCw, Palette,
  ExternalLink, FileUp, Monitor, ClipboardList, Paintbrush, Bell, Layers, Newspaper, MapPin,
  UtensilsCrossed, ArrowUp, ArrowDown
} from 'lucide-react';
import ClubNewsAdmin from '@/components/club/ClubNewsAdmin';
import { Textarea } from "@/components/ui/textarea";
import CustomSessionEditor from '@/components/booking/CustomSessionEditor';
import RinkConfigForm from '@/components/club/RinkConfigForm';
import { getRinkConfig } from '@/lib/rinkConfig';
import AccoladesSection from '@/components/accolades/AccoladesSection';
import AffiliatedCountiesSection from '@/components/club/AffiliatedCountiesSection';
import TeamSheetTemplateSettings from '@/components/selection/TeamSheetTemplateSettings';
import ClubRolesSection from '@/components/club/ClubRolesSection';
import CompetitionFormDialog from '@/components/selection/CompetitionFormDialog';
import useClubCompetitions from '@/hooks/useClubCompetitions';
import BulkBookingImportModal from '@/components/booking/BulkBookingImportModal';
import { toast } from "sonner";
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { markOnboardingComplete } from '@/lib/onboardingChecklist';
import { useConfirm } from '@/lib/ConfirmContext';

// ─── Tab definitions ──────────────────────────────────────────────────────────
const TABS = [
  { id: 'general',      label: 'General',                icon: Settings  },
  { id: 'rinks',        label: 'Rinks & Bookings',       icon: Layers    },
  { id: 'members',      label: 'Members',                icon: Users     },
  { id: 'roles',        label: 'Roles',                  icon: ShieldCheck },
  { id: 'competitions', label: 'Match Types & Competitions',            icon: Trophy    },
  { id: 'news',         label: 'Club News',              icon: Newspaper },
  { id: 'display',      label: 'Display & Integrations', icon: Tv        },
];

// ─── Reusable SaveButton ──────────────────────────────────────────────────────
function SaveButton({ isPending, onClick }) {
  return (
    <div className="pt-4 border-t mt-6">
      <Button
        type="button"
        onClick={onClick}
        className="w-full bg-emerald-600 hover:bg-emerald-700"
        disabled={isPending}
      >
        {isPending ? (
          <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving…</>
        ) : (
          <><Save className="w-4 h-4 mr-2" />Save Settings</>
        )}
      </Button>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function ClubSettings() {
  const [searchParams] = useSearchParams();
  const clubId = searchParams.get('clubId');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('general');

  // ── State ──────────────────────────────────────────────────────────────────
  const [rinkCount, setRinkCount] = useState(6);
  const [openingTime, setOpeningTime] = useState('10:00');
  const [closingTime, setClosingTime] = useState('21:00');
  const [sessionDuration, setSessionDuration] = useState(2);
  const [useCustomSessions, setUseCustomSessions] = useState(false);
  const [customSessions, setCustomSessions] = useState([]);
  const [autoApprove, setAutoApprove] = useState(false);
  const [openRollups, setOpenRollups] = useState(false);
  const [privateRollups, setPrivateRollups] = useState(false);
  const [emailMemberNotifications, setEmailMemberNotifications] = useState(true);
  const [smsMemberNotifications, setSmsMemberNotifications] = useState(false);
  const [defaultLandingPage, setDefaultLandingPage] = useState('rink_booking');
  const [membershipTypes, setMembershipTypes] = useState([]);
  const [newTypeName, setNewTypeName] = useState('');
  const [addTypeOpen, setAddTypeOpen] = useState(false);
  const [membershipFeeEnabled, setMembershipFeeEnabled] = useState(false);
  const [membershipFeeAmount, setMembershipFeeAmount] = useState('');
  const [membershipFeeDescription, setMembershipFeeDescription] = useState('');
  const [tvCycleSeconds, setTvCycleSeconds] = useState(30);
  const [altViewSelection, setAltViewSelection] = useState(false);
  const [altViewLeagues, setAltViewLeagues] = useState(false);
  const [scorecardFormat, setScorecardFormat] = useState('pdf');
  const [useCustomScorecardLayout, setUseCustomScorecardLayout] = useState(false);
  const [importBookingsOpen, setImportBookingsOpen] = useState(false);
  const [teamSheetSettings, setTeamSheetSettings] = useState({});
  const handleTeamSheetChange = useCallback((vals) => setTeamSheetSettings(vals), []);
  const [stripePublishableKey, setStripePublishableKey] = useState('');
  const [stripeSecretKey, setStripeSecretKey] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [compFormOpen, setCompFormOpen] = useState(false);
  const [editingCompetition, setEditingCompetition] = useState(null);
  const [kioskModeEnabled, setKioskModeEnabled] = useState(false);
  const [kioskAccountEmail, setKioskAccountEmail] = useState('');
  const [assigningMemberIds, setAssigningMemberIds] = useState(false);
  const [memberIdAssignResult, setMemberIdAssignResult] = useState(null);
  const [competitionRegistrationEnabled, setCompetitionRegistrationEnabled] = useState(false);
  const [competitionPageHeader, setCompetitionPageHeader] = useState('');
  const [showPlatformCompetitions, setShowPlatformCompetitions] = useState(true);
  const [clubTheme, setClubTheme] = useState('emerald');
  const [memberLandingPageEnabled, setMemberLandingPageEnabled] = useState(false);
  const [venueAddress, setVenueAddress] = useState('');
  const [supperFoodEnabled, setSupperFoodEnabled] = useState(false);
  const [supperFoodOptions, setSupperFoodOptions] = useState([]);
  const [newSupperOption, setNewSupperOption] = useState('');
  const [dualGreensEnabled, setDualGreensEnabled] = useState(false);
  const [indoorConfig, setIndoorConfig] = useState({});
  const [outdoorConfig, setOutdoorConfig] = useState({});

  // ── Auth / routing ─────────────────────────────────────────────────────────
  useEffect(() => {
    base44.auth.me().then(setUser);
  }, []);

  useEffect(() => {
    if (!clubId) navigate(createPageUrl('ClubSelector'));
  }, [clubId, navigate]);

  // ── Queries ────────────────────────────────────────────────────────────────
  const { data: club, isLoading: clubLoading } = useQuery({
    queryKey: ['club', clubId],
    queryFn: async () => (await base44.entities.Club.filter({ id: clubId }))[0],
    enabled: !!clubId,
  });

  const { data: membership, isLoading: membershipLoading } = useQuery({
    queryKey: ['myMembership', clubId, user?.email],
    queryFn: async () => (await base44.entities.ClubMembership.filter({ club_id: clubId, user_email: user.email }))[0],
    enabled: !!clubId && !!user?.email,
  });

  const {
    clubCompetitions: competitions,
    createCompetition,
    updateCompetition,
    deleteCompetition,
  } = useClubCompetitions(clubId);

  const { data: members = [] } = useQuery({
    queryKey: ['clubMembers', clubId],
    queryFn: () => base44.entities.ClubMembership.filter({ club_id: clubId, status: 'approved' }),
    enabled: !!clubId,
  });

  // ── Hydrate state from club data ───────────────────────────────────────────
  useEffect(() => {
    if (!club) return;
    setRinkCount(club.rink_count || 6);
    setOpeningTime(club.opening_time || '10:00');
    setClosingTime(club.closing_time || '21:00');
    setSessionDuration(club.session_duration || 2);
    setUseCustomSessions(club.use_custom_sessions || false);
    setCustomSessions(club.custom_sessions || []);
    setAutoApprove(club.auto_approve_bookings || false);
    setOpenRollups(club.open_rollups || false);
    setPrivateRollups(club.private_rollups || false);
    setEmailMemberNotifications(club.email_member_notifications !== false);
    setSmsMemberNotifications(club.sms_member_notifications || false);
    setDefaultLandingPage(club.default_landing_page || 'rink_booking');
    setMembershipTypes((club.membership_types || []).map(t => (typeof t === 'string' ? t : t.name)));
    setLogoUrl(club.logo_url || '');
    setMembershipFeeEnabled(club.membership_fee_enabled || false);
    setMembershipFeeAmount(club.membership_fee_amount_pence ? (club.membership_fee_amount_pence / 100).toString() : '');
    setMembershipFeeDescription(club.membership_fee_description || '');
    setStripePublishableKey(club.stripe_publishable_key || '');
    setStripeSecretKey(club.stripe_secret_key || '');
    setTvCycleSeconds(club.tv_display_cycle_seconds || 30);
    setAltViewSelection(club.alt_view_selection || false);
    setAltViewLeagues(club.alt_view_leagues || false);
    setScorecardFormat(club.scorecard_format || 'pdf');
    setUseCustomScorecardLayout(club.use_custom_scorecard_layout || false);
    setKioskModeEnabled(club.kiosk_mode_enabled || false);
    setKioskAccountEmail(club.kiosk_account_email || '');
    setCompetitionRegistrationEnabled(club.competition_registration_enabled || false);
    setCompetitionPageHeader(club.competition_page_header || '');
    setShowPlatformCompetitions(club.show_platform_competitions !== false);
    setClubTheme(club.club_theme || 'emerald');
    setMemberLandingPageEnabled(club.member_landing_page_enabled || false);
    setVenueAddress(club.venue_address || '');
    setSupperFoodEnabled(!!club.supper_food_enabled);
    setSupperFoodOptions(club.supper_food_options || []);
    setDualGreensEnabled(!!club.dual_greens_enabled);
    setIndoorConfig(club.indoor_rink_config?.rink_count ? club.indoor_rink_config : getRinkConfig({ ...club, dual_greens_enabled: true }, 'indoor'));
    setOutdoorConfig(club.outdoor_rink_config?.rink_count ? club.outdoor_rink_config : getRinkConfig({ ...club, dual_greens_enabled: true }, 'outdoor'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [club?.id]);

  // ── Logo upload ────────────────────────────────────────────────────────────
  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    setLogoUrl(file_url);
    setUploadingLogo(false);
    toast.success('Logo uploaded');
  };

  // ── Mutations ──────────────────────────────────────────────────────────────
  const updateMutation = useMutation({
    mutationFn: (data) => base44.functions.invoke('updateClubSettings', { clubId, updates: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['club', clubId] });
      toast.success('Settings saved successfully');
      markOnboardingComplete(clubId, 'settings');
    },
    onError: (err) => {
      console.error('Save error:', err);
      toast.error('Failed to save settings: ' + (err?.message || 'Unknown error'));
    },
  });

  // ── Guards ─────────────────────────────────────────────────────────────────
  const isClubAdmin = membership?.role === 'admin' && membership?.status === 'approved';

  if (!clubId) return null;

  if (!user || membershipLoading || clubLoading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-emerald-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!isClubAdmin) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 flex items-center justify-center">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center p-8">
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-red-100 flex items-center justify-center">
            <ShieldAlert className="w-10 h-10 text-red-500" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
          <p className="text-gray-600 mb-6">You need club admin privileges to access settings.</p>
          <Link to={createPageUrl('BookRink') + `?clubId=${clubId}`}>
            <Button className="bg-emerald-600 hover:bg-emerald-700">Go to Bookings</Button>
          </Link>
        </motion.div>
      </div>
    );
  }

  // ── Helpers ────────────────────────────────────────────────────────────────
  const handleAddMembershipType = () => {
    if (!newTypeName.trim()) return;
    if (membershipTypes.includes(newTypeName.trim())) {
      toast.error('A membership type with that name already exists');
      return;
    }
    setMembershipTypes([...membershipTypes, newTypeName.trim()]);
    setNewTypeName('');
    setAddTypeOpen(false);
  };

  const handleRemoveMembershipType = (name) => setMembershipTypes(membershipTypes.filter(t => t !== name));

  // ── Friendly match supper food options ─────────────────────────────────────
  const handleAddSupperOption = () => {
    const name = newSupperOption.trim();
    if (!name) return;
    if (supperFoodOptions.includes(name)) {
      toast.error('That food option already exists');
      return;
    }
    setSupperFoodOptions([...supperFoodOptions, name]);
    setNewSupperOption('');
  };

  const handleRemoveSupperOption = (index) => {
    setSupperFoodOptions(supperFoodOptions.filter((_, i) => i !== index));
  };

  const handleMoveSupperOption = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= supperFoodOptions.length) return;
    const next = [...supperFoodOptions];
    [next[index], next[target]] = [next[target], next[index]];
    setSupperFoodOptions(next);
  };

  const handleSaveCompetition = async (data) => {
    try {
      if (editingCompetition) {
        await updateCompetition.mutateAsync({ id: editingCompetition.id, data });
      } else {
        await createCompetition.mutateAsync(data);
      }
      setCompFormOpen(false);
      setEditingCompetition(null);
    } catch {
      // the shared hook shows the error toast
    }
  };

  const handleDeleteCompetition = async (comp) => {
    const ok = await confirm({
      title: 'Delete competition?',
      description: `"${comp.name}" is removed from match selection and from members' availability choices.`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    deleteCompetition.mutate(comp.id);
  };

  // ── Core save ──────────────────────────────────────────────────────────────
  const handleSave = () => {
    // When both greens are enabled the top-level rink fields mirror the primary green,
    // so screens that don't know about greens still show the right numbers.
    const normaliseGreenConfig = (config) => ({
      rink_count: parseInt(config.rink_count) || 6,
      opening_time: config.opening_time || '10:00',
      closing_time: config.closing_time || '21:00',
      session_duration: parseFloat(config.session_duration) || 2,
      use_custom_sessions: !!config.use_custom_sessions,
      custom_sessions: config.use_custom_sessions ? (config.custom_sessions || []) : [],
    });
    const primaryConfig = normaliseGreenConfig(club?.season === 'outdoor' ? outdoorConfig : indoorConfig);

    const payload = {
      rink_count: dualGreensEnabled ? primaryConfig.rink_count : parseInt(rinkCount) || club?.rink_count || 6,
      opening_time: dualGreensEnabled ? primaryConfig.opening_time : openingTime,
      closing_time: dualGreensEnabled ? primaryConfig.closing_time : closingTime,
      session_duration: dualGreensEnabled ? primaryConfig.session_duration : parseFloat(sessionDuration) || club?.session_duration || 2,
      use_custom_sessions: dualGreensEnabled ? primaryConfig.use_custom_sessions : useCustomSessions,
      custom_sessions: dualGreensEnabled ? primaryConfig.custom_sessions : (useCustomSessions ? customSessions : []),
      dual_greens_enabled: dualGreensEnabled,
      indoor_rink_config: normaliseGreenConfig(indoorConfig),
      outdoor_rink_config: normaliseGreenConfig(outdoorConfig),
      auto_approve_bookings: autoApprove,
      open_rollups: openRollups,
      private_rollups: privateRollups,
      email_member_notifications: emailMemberNotifications,
      sms_member_notifications: smsMemberNotifications,
      membership_types: membershipTypes.map(t => (typeof t === 'string' ? t : t.name)),
      logo_url: logoUrl,
      default_landing_page: defaultLandingPage,
      membership_fee_enabled: membershipFeeEnabled,
      membership_fee_amount_pence: membershipFeeAmount ? Math.round(parseFloat(membershipFeeAmount) * 100) : null,
      membership_fee_description: membershipFeeDescription,
      stripe_publishable_key: stripePublishableKey || null,
      stripe_secret_key: stripeSecretKey || null,
      tv_display_cycle_seconds: parseInt(tvCycleSeconds) || 30,
      alt_view_selection: altViewSelection,
      alt_view_leagues: altViewLeagues,
      scorecard_format: scorecardFormat,
      use_custom_scorecard_layout: useCustomScorecardLayout,
      kiosk_mode_enabled: kioskModeEnabled,
      kiosk_account_email: kioskAccountEmail || null,
      competition_registration_enabled: competitionRegistrationEnabled,
      competition_page_header: competitionPageHeader || null,
      show_platform_competitions: showPlatformCompetitions,
      club_theme: clubTheme,
      member_landing_page_enabled: memberLandingPageEnabled,
      venue_address: venueAddress || null,
      supper_food_enabled: supperFoodEnabled,
      supper_food_options: supperFoodOptions,
      ...teamSheetSettings,
    };
    updateMutation.mutate(payload);
  };

  // ── Tab content renderers ──────────────────────────────────────────────────

  // GENERAL
  const renderGeneral = () => (
    <div className="space-y-6">
      {/* Club Logo */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Image className="w-5 h-5" />Club Logo</CardTitle>
          <CardDescription>Upload a logo for your club (appears on printable documents)</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            {logoUrl ? (
              <img src={logoUrl} alt="Club logo" className="w-20 h-20 object-contain rounded-lg border" />
            ) : (
              <div className="w-20 h-20 bg-gray-100 rounded-lg flex items-center justify-center">
                <Image className="w-8 h-8 text-gray-400" />
              </div>
            )}
            <div>
              <Label htmlFor="logo-upload" className="cursor-pointer">
                <div className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-gray-50">
                  {uploadingLogo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {logoUrl ? 'Change Logo' : 'Upload Logo'}
                </div>
              </Label>
              <input id="logo-upload" type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} disabled={uploadingLogo} />
              {logoUrl && (
                <Button type="button" variant="ghost" size="sm" className="mt-2 text-red-600" onClick={() => setLogoUrl('')}>
                  Remove Logo
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Club Address */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><MapPin className="w-5 h-5" />Club Address</CardTitle>
          <CardDescription>Shown on selections and team sheets when 'Display venue address' is ticked</CardDescription>
        </CardHeader>
        <CardContent>
          <Label htmlFor="club-venue-address">Address</Label>
          <Textarea
            id="club-venue-address"
            rows={3}
            className="mt-1.5"
            value={venueAddress}
            onChange={(e) => setVenueAddress(e.target.value)}
            placeholder="e.g. Bowls Club House, Recreation Road, Andover, Hampshire SP10 1AA"
          />
        </CardContent>
      </Card>

      {/* Default Landing Page */}
      {club?.module_homepage && (
        <Card>
          <CardHeader>
            <CardTitle>Homepage Settings</CardTitle>
            <CardDescription>Configure the club homepage landing behaviour</CardDescription>
          </CardHeader>
          <CardContent>
            <Label>Default Landing Page</Label>
            <p className="text-sm text-gray-500 mb-2">Choose what members see first when entering your club.</p>
            <Select value={defaultLandingPage} onValueChange={setDefaultLandingPage}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="rink_booking">Rink Booking</SelectItem>
                <SelectItem value="homepage">Club Homepage</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      )}

      {/* Member Landing Page */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Monitor className="w-5 h-5" />Member Landing Page</CardTitle>
          <CardDescription>Choose what members see immediately after logging in to your club</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-base">Enable Member Dashboard</Label>
              <p className="text-sm text-gray-500">When enabled, members are directed to a personalised dashboard showing their bookings, selections, and fixtures after login</p>
            </div>
            <Switch checked={memberLandingPageEnabled} onCheckedChange={setMemberLandingPageEnabled} />
          </div>
        </CardContent>
      </Card>

      {/* Alternative Page Views */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Settings className="w-5 h-5" />Alternative Page Views</CardTitle>
          <CardDescription>Switch specific pages to a cleaner, table-based layout</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-base">Selection — Table View</Label>
              <p className="text-sm text-gray-500">Show team selections as a compact table instead of cards</p>
            </div>
            <Switch checked={altViewSelection} onCheckedChange={setAltViewSelection} />
          </div>
          <div className="flex items-center justify-between pt-4 border-t">
            <div>
              <Label className="text-base">League Admin — Table View</Label>
              <p className="text-sm text-gray-500">Show the League Admin page as a compact table/accordion instead of cards</p>
            </div>
            <Switch checked={altViewLeagues} onCheckedChange={setAltViewLeagues} />
          </div>
        </CardContent>
      </Card>

      {/* TV Display */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Tv className="w-5 h-5" />TV / Display Board</CardTitle>
          <CardDescription>Configure the fullscreen rink display for TVs and monitors in the clubhouse</CardDescription>
        </CardHeader>
        <CardContent>
          <Label>Day cycle duration (seconds)</Label>
          <p className="text-sm text-gray-500 mb-2">How long to show each day before switching between Today and Tomorrow.</p>
          <Input type="number" min="5" max="300" value={tvCycleSeconds} onChange={(e) => setTvCycleSeconds(e.target.value)} className="w-32" />
        </CardContent>
      </Card>

      {/* Kiosk Mode */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Monitor className="w-5 h-5" />Kiosk Mode</CardTitle>
          <CardDescription>Enable touchscreen member login for a kiosk device in the clubhouse</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-base">Enable Kiosk Mode</Label>
              <p className="text-sm text-gray-500">Members select their name on the kiosk to book rinks without signing in</p>
            </div>
            <Switch checked={kioskModeEnabled} onCheckedChange={setKioskModeEnabled} />
          </div>
          {kioskModeEnabled && (
            <div>
              <Label>Kiosk Account</Label>
              <p className="text-sm text-gray-500 mb-2">The member account the kiosk stays signed in as. Use a dedicated account that is an approved member of this club (e.g. clubtablet@yourclub.com).</p>
              <Select value={kioskAccountEmail} onValueChange={setKioskAccountEmail}>
                <SelectTrigger><SelectValue placeholder="Choose the kiosk account member" /></SelectTrigger>
                <SelectContent>
                  {members.map(m => {
                    const label = (m.user_name || `${m.first_name || ''} ${m.surname || ''}`.trim() || m.user_email);
                    return <SelectItem key={m.user_email} value={m.user_email}>{label} — {m.user_email}</SelectItem>;
                  })}
                </SelectContent>
              </Select>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Custom Scorecard Layout */}
      {club?.module_custom_branding && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Palette className="w-5 h-5" />Custom Scorecard Layout</CardTitle>
            <CardDescription>Design a custom scorecard layout for this club.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-base">Use Custom Scorecard Layout</Label>
                <p className="text-sm text-gray-500">Override the default scorecard design with your custom layout</p>
              </div>
              <Switch checked={useCustomScorecardLayout} onCheckedChange={setUseCustomScorecardLayout} />
            </div>
            {useCustomScorecardLayout && (
              <div className="pt-2">
                <Link to={createPageUrl('ScorecardLayoutEditor') + `?clubId=${clubId}`}>
                  <Button type="button" variant="outline" className="w-full border-blue-300 text-blue-700 hover:bg-blue-50">
                    <ExternalLink className="w-4 h-4 mr-2" />Edit Layout
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Team Sheet Print Template */}
      {club?.module_selection !== false && club?.id && (
        <TeamSheetTemplateSettings key={club.id} club={club} onChange={handleTeamSheetChange} />
      )}

      {/* Function Room API Key */}
      {club?.module_function_rooms && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><DoorOpen className="w-5 h-5" />Function Room Bookings — API Key</CardTitle>
            <CardDescription>This key authenticates requests from your external website to the function room availability and booking API.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <Input readOnly value={club?.function_room_api_key || '(no key generated yet)'} className="font-mono text-sm" />
              <Button type="button" variant="outline" onClick={async () => {
                const newKey = 'frk_' + crypto.randomUUID().replace(/-/g, '');
                await base44.functions.invoke('updateClubSettings', { clubId, updates: { function_room_api_key: newKey } });
                queryClient.invalidateQueries({ queryKey: ['club', clubId] });
                toast.success('New API key generated');
              }}>
                <RefreshCw className="w-4 h-4 mr-1" />{club?.function_room_api_key ? 'Regenerate' : 'Generate'}
              </Button>
            </div>
            {club?.function_room_api_key && (
              <div className="bg-gray-50 rounded-lg p-3 text-xs text-gray-600 space-y-2">
                <p className="font-semibold text-gray-800">API Usage</p>
                <p>POST to your function endpoint with JSON body. Two routes:</p>
                <p className="font-mono bg-white rounded p-2 border">
                  {'{'}"route": "check_availability", "club_id": "{clubId}", "api_key": "YOUR_KEY", "date": "2024-06-01", "start_time": "14:00", "duration_hours": 2{'}'}
                </p>
                <p className="font-mono bg-white rounded p-2 border">
                  {'{'}"route": "submit_booking", "club_id": "{clubId}", "api_key": "YOUR_KEY", "room_id": "ROOM_ID", "date": "2024-06-01", "start_time": "14:00", "duration_hours": 2, "contact_name": "John Smith", "contact_email": "john@example.com"{'}'}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}



      {/* Friendly Match Supper */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><UtensilsCrossed className="w-5 h-5" />Friendly Match Supper</CardTitle>
          <CardDescription>Offer supper food choices to the players and reserves selected for Friendly matches</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label className="text-base">Enable supper food</Label>
              <p className="text-sm text-gray-500">Selected players and named reserves can choose their supper from the list below</p>
            </div>
            <Switch checked={supperFoodEnabled} onCheckedChange={setSupperFoodEnabled} />
          </div>

          {supperFoodEnabled && (
            <div className="space-y-3">
              <Label className="text-base">Food options</Label>
              {supperFoodOptions.length === 0 ? (
                <p className="text-sm text-gray-500">No options yet. Add at least one, for example Sandwiches.</p>
              ) : (
                <div className="space-y-2">
                  {supperFoodOptions.map((option, index) => (
                    <div key={`${option}-${index}`} className="flex items-center gap-2">
                      <div className="flex-1 min-w-0 px-3 py-2.5 rounded-lg border bg-gray-50 text-base text-gray-900 truncate">
                        {option}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-11 w-11 shrink-0"
                        disabled={index === 0}
                        onClick={() => handleMoveSupperOption(index, -1)}
                        aria-label={`Move ${option} up`}
                      >
                        <ArrowUp className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-11 w-11 shrink-0"
                        disabled={index === supperFoodOptions.length - 1}
                        onClick={() => handleMoveSupperOption(index, 1)}
                        aria-label={`Move ${option} down`}
                      >
                        <ArrowDown className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-11 w-11 shrink-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                        onClick={() => handleRemoveSupperOption(index)}
                        aria-label={`Remove ${option}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  value={newSupperOption}
                  onChange={(e) => setNewSupperOption(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddSupperOption(); } }}
                  placeholder="e.g. Sausage rolls"
                  className="h-11 text-base"
                />
                <Button
                  type="button"
                  onClick={handleAddSupperOption}
                  disabled={!newSupperOption.trim()}
                  className="h-11 bg-emerald-600 hover:bg-emerald-700 shrink-0"
                >
                  <Plus className="w-4 h-4 mr-1" />Add option
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Affiliated Counties */}
      <AffiliatedCountiesSection clubId={clubId} isClubAdmin={membership?.role === 'admin' && membership?.status === 'approved'} />

      <SaveButton isPending={updateMutation.isPending} onClick={handleSave} />
    </div>
  );

  // RINKS & BOOKINGS
  const renderRinks = () => (
    <div className="space-y-6">
      {/* Indoor / outdoor greens */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Settings className="w-5 h-5" />Greens</CardTitle>
          <CardDescription>Run separate indoor and outdoor greens, each with its own rinks and session times</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-base">Both indoor and outdoor greens</Label>
              <p className="text-sm text-gray-500">Members choose a green before booking. Each green has its own rinks, opening hours and sessions.</p>
            </div>
            <Switch checked={dualGreensEnabled} onCheckedChange={setDualGreensEnabled} />
          </div>
        </CardContent>
      </Card>

      {dualGreensEnabled ? (
        <>
          <RinkConfigForm
            title="Indoor Green"
            description="Rinks and session times for the indoor green"
            value={indoorConfig}
            onChange={setIndoorConfig}
          />
          <RinkConfigForm
            title="Outdoor Green"
            description="Rinks and session times for the outdoor green"
            value={outdoorConfig}
            onChange={setOutdoorConfig}
          />
        </>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Settings className="w-5 h-5" />Rink Configuration</CardTitle>
            <CardDescription>Configure the number of rinks and operating hours</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Number of Rinks</Label>
              <Input type="number" min="1" max="20" value={rinkCount} onChange={(e) => setRinkCount(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Opening Time</Label>
                <Input type="time" value={openingTime} onChange={(e) => setOpeningTime(e.target.value)} />
              </div>
              <div>
                <Label>Closing Time</Label>
                <Input type="time" value={closingTime} onChange={(e) => setClosingTime(e.target.value)} />
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t">
              <div>
                <Label className="text-base">Custom Session Times</Label>
                <p className="text-sm text-gray-500">Define specific session time ranges instead of a fixed duration</p>
              </div>
              <Switch checked={useCustomSessions} onCheckedChange={setUseCustomSessions} />
            </div>
            {!useCustomSessions ? (
              <div>
                <Label>Session Duration (hours)</Label>
                <Input type="number" min="1" max="4" value={sessionDuration} onChange={(e) => setSessionDuration(e.target.value)} />
              </div>
            ) : (
              <div>
                <Label className="mb-2 block">Session Time Ranges</Label>
                <p className="text-xs text-gray-500 mb-3">Define sessions within {openingTime}–{closingTime}. Minimum 15-minute intervals.</p>
                <CustomSessionEditor sessions={customSessions} onChange={setCustomSessions} openingTime={openingTime} closingTime={closingTime} />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Booking Settings */}
      <Card>
        <CardHeader>
          <CardTitle>Booking Settings</CardTitle>
          <CardDescription>Configure how bookings are handled</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-base">Auto-approve Bookings</Label>
              <p className="text-sm text-gray-500">Automatically approve all new bookings without requiring admin approval</p>
            </div>
            <Switch checked={autoApprove} onCheckedChange={setAutoApprove} />
          </div>
          <div className="flex items-center justify-between pt-4 border-t">
            <div>
              <Label className="text-base">Open Roll-ups</Label>
              <p className="text-sm text-gray-500">Allow members to join roll-up sessions booked by others (max 8 per session)</p>
            </div>
            <Switch checked={openRollups} onCheckedChange={(v) => { setOpenRollups(v); if (!v) setPrivateRollups(false); }} />
          </div>
          {openRollups && (
            <div className="flex items-center justify-between pt-4 border-t">
              <div>
                <Label className="text-base">Private Roll-ups</Label>
                <p className="text-sm text-gray-500">Add a "Private Roll-up" competition type (not joinable)</p>
              </div>
              <Switch checked={privateRollups} onCheckedChange={setPrivateRollups} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Import Bookings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileUp className="w-5 h-5" />Import Bookings</CardTitle>
          <CardDescription>Bulk-import bookings from a CSV file</CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" variant="outline" onClick={() => setImportBookingsOpen(true)} className="w-full">
            <FileUp className="w-4 h-4 mr-2" />Import Bookings from CSV
          </Button>
        </CardContent>
      </Card>

      <SaveButton isPending={updateMutation.isPending} onClick={handleSave} />
    </div>
  );

  // MEMBERS
  const renderMembers = () => (
    <div className="space-y-6">
      {/* Membership Types */}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><Users className="w-5 h-5" />Membership Types</CardTitle>
              <CardDescription className="mt-1">Define the membership types available at your club.</CardDescription>
            </div>
            <Button type="button" size="sm" className="bg-emerald-600 hover:bg-emerald-700 shrink-0" onClick={() => setAddTypeOpen(true)}>
              <Plus className="w-4 h-4 mr-1" />Add Type
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {membershipTypes.length === 0 ? (
            <p className="text-sm text-gray-400 italic text-center py-4">No membership types defined yet. Click "Add Type" to get started.</p>
          ) : (
            <div className="space-y-2">
              {membershipTypes.map(t => (
                <div key={t} className="flex items-center justify-between px-3 py-2 rounded-lg border text-sm bg-gray-50">
                  <span className="font-medium">{t}</span>
                  <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0 text-gray-400 hover:text-red-500" onClick={() => handleRemoveMembershipType(t)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
          {addTypeOpen && (
            <div className="mt-4 border rounded-lg p-4 space-y-3 bg-gray-50">
              <p className="text-sm font-medium text-gray-700">New Membership Type</p>
              <Input value={newTypeName} onChange={e => setNewTypeName(e.target.value)} placeholder="e.g. Full Playing Member"
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddMembershipType(); } }} />
              <div className="flex gap-2">
                <Button type="button" size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={handleAddMembershipType}>Add</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => { setAddTypeOpen(false); setNewTypeName(''); }}>Cancel</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Notifications */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Bell className="w-5 h-5" />Notification Settings</CardTitle>
          <CardDescription>Configure how members receive notifications</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-base">Email Member Notifications</Label>
              <p className="text-sm text-gray-500">Send email notifications to members when they are selected for matches</p>
            </div>
            <Switch checked={emailMemberNotifications} onCheckedChange={setEmailMemberNotifications} />
          </div>
          {club?.module_sms_notifications && (
            <div className="flex items-center justify-between pt-4 border-t">
              <div>
                <Label className="text-base">SMS Member Notifications</Label>
                <p className="text-sm text-gray-500">Send SMS notifications to members when they are selected for matches</p>
              </div>
              <Switch checked={smsMemberNotifications} onCheckedChange={setSmsMemberNotifications} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Membership Payments */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><CreditCard className="w-5 h-5" />Membership Payments (Stripe)</CardTitle>
          <CardDescription>Enable online membership fee collection via Stripe. Optionally provide your own Stripe keys so payments go directly to your club account.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-base">Enable Membership Fee Collection</Label>
              <p className="text-sm text-gray-500">Show a payment option on member profiles</p>
            </div>
            <Switch checked={membershipFeeEnabled} onCheckedChange={setMembershipFeeEnabled} />
          </div>
          {membershipFeeEnabled && (
            <>
              <div>
                <Label>Fee Amount (£)</Label>
                <Input type="number" min="0" step="0.01" value={membershipFeeAmount} onChange={e => setMembershipFeeAmount(e.target.value)} placeholder="e.g. 50.00" />
              </div>
              <div>
                <Label>Payment Description</Label>
                <Input value={membershipFeeDescription} onChange={e => setMembershipFeeDescription(e.target.value)} placeholder="e.g. Annual Membership 2024/25" />
              </div>
              <div className="border-t pt-4 space-y-3">
                <p className="text-sm font-medium text-gray-700">Your Stripe Keys (optional)</p>
                <p className="text-xs text-gray-500">Leave blank to use the platform Stripe account. Provide your own keys to receive payments directly into your Stripe account.</p>
                <div>
                  <Label>Stripe Publishable Key</Label>
                  <Input value={stripePublishableKey} onChange={e => setStripePublishableKey(e.target.value)} placeholder="pk_live_..." />
                </div>
                <div>
                  <Label>Stripe Secret Key</Label>
                  <Input type="password" value={stripeSecretKey} onChange={e => setStripeSecretKey(e.target.value)} placeholder="sk_live_..." />
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <SaveButton isPending={updateMutation.isPending} onClick={handleSave} />
    </div>
  );

  // COMPETITIONS
  const renderCompetitions = () => (
    <div className="space-y-6">
      {/* Competitions list */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><Trophy className="w-5 h-5" />Match Types</CardTitle>
              <CardDescription>Define Match Types for the team selection function</CardDescription>
            </div>
            <Button type="button" size="sm" onClick={() => { setEditingCompetition(null); setCompFormOpen(true); }} className="bg-emerald-600 hover:bg-emerald-700">
              <Plus className="w-4 h-4 mr-2" />Add
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {competitions.length === 0 ? (
            <div className="py-8 text-center text-gray-500">
              <Trophy className="w-12 h-12 mx-auto mb-2 text-gray-300" />
              <p className="text-sm">No Match Types defined yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {competitions.map(comp => (
                <div key={comp.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">{comp.name}</p>
                    <p className="text-sm text-gray-600">{comp.season === 'outdoor' ? 'Outdoor' : 'Indoor'} • {comp.players_per_rink} players • {comp.home_rinks} home • {comp.away_rinks || 0} away</p>
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="ghost" size="sm" onClick={() => { setEditingCompetition(comp); setCompFormOpen(true); }}><Pencil className="w-4 h-4" /></Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => handleDeleteCompetition(comp)} className="text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Platform competitions visibility */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Trophy className="w-5 h-5" />Platform Competitions</CardTitle>
          <CardDescription>Competitions run by Bowls Time that are available to every club</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-start justify-between gap-4">
            <Label htmlFor="show-platform-competitions" className="text-base">Show platform competitions</Label>
            <Switch
              id="show-platform-competitions"
              checked={showPlatformCompetitions}
              onCheckedChange={setShowPlatformCompetitions}
            />
          </div>
          <p className="text-sm text-gray-500 mt-2">
            {showPlatformCompetitions
              ? 'On: platform competitions appear everywhere competitions are used — Match Selection, the Selection Editor, Club Fixtures and Games I Want To Play In.'
              : 'Off: platform competitions are hidden across the app, so your members only see your club\'s own Match Types.'}
          </p>
        </CardContent>
      </Card>

      {/* Competition Registration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ClipboardList className="w-5 h-5" />Competition Registration</CardTitle>
          <CardDescription>Allow members to enter club competitions directly from the app</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-base">Enable Competition Registration</Label>
              <p className="text-sm text-gray-500">Show the Competition Registration page to all approved members</p>
            </div>
            <Switch checked={competitionRegistrationEnabled} onCheckedChange={setCompetitionRegistrationEnabled} />
          </div>
          {competitionRegistrationEnabled && (
            <div>
              <Label>Page Header Message</Label>
              <p className="text-sm text-gray-500 mb-2">Optional wording shown at the top of the Competition Registration page. Leave blank to show nothing.</p>
              <Textarea value={competitionPageHeader} onChange={e => setCompetitionPageHeader(e.target.value)}
                placeholder="e.g. Entry fees are payable to the Club Treasurer. Contact secretary@club.com for queries." rows={4} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Accolades */}
      <AccoladesSection
        clubId={clubId}
        moduleEnabled={!!club?.module_accolades}
        members={members}
        onToggleModule={async (v) => {
          await base44.functions.invoke('updateClubSettings', { clubId, updates: { module_accolades: v } });
          queryClient.invalidateQueries({ queryKey: ['club', clubId] });
          toast.success(v ? 'Accolades enabled' : 'Accolades disabled');
        }}
      />

      <SaveButton isPending={updateMutation.isPending} onClick={handleSave} />
    </div>
  );

  const renderNews = () => (
    <div className="space-y-6">
      <ClubNewsAdmin clubId={clubId} />
    </div>
  );

  // ROLES
  const renderRoles = () => (
    <ClubRolesSection clubId={clubId} currentUser={user} />
  );

  const tabContent = {
    general: renderGeneral,
    rinks: renderRinks,
    members: renderMembers,
    roles: renderRoles,
    competitions: renderCompetitions,
    news: renderNews,
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
      {/* Wider container: max-w-2xl on mobile, max-w-4xl on desktop */}
      <div className="max-w-2xl lg:max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page header */}
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Club Settings</h1>
          <p className="text-gray-600">{club?.name} • Configure club preferences</p>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          {/* Tab strip */}
          <div className="flex gap-1 p-1 bg-gray-100 rounded-xl mb-6 overflow-x-auto">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all flex-1 justify-center
                  ${activeTab === id
                    ? 'bg-white text-emerald-700 shadow-sm ring-1 ring-black/5'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-white/60'}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>

          {/* Tab panels */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              {tabContent[activeTab]?.()}
            </motion.div>
          </AnimatePresence>
        </motion.div>

        {/* Modals */}
        <BulkBookingImportModal
          open={importBookingsOpen}
          onClose={() => setImportBookingsOpen(false)}
          clubId={clubId}
          onSuccess={() => { toast.success('Bookings imported successfully'); setImportBookingsOpen(false); }}
        />

        <CompetitionFormDialog
          open={compFormOpen}
          onClose={() => { setCompFormOpen(false); setEditingCompetition(null); }}
          competition={editingCompetition}
          defaultSeason={club?.season === 'outdoor' ? 'outdoor' : 'indoor'}
          onSaved={handleSaveCompetition}
        />
      </div>
    </div>
  );
}