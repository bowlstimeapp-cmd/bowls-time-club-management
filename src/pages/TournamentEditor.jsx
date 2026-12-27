import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { 
  ArrowLeft, 
  Loader2, 
  Save, 
  Send, 
  Shuffle,
  ShieldAlert,
  Trophy,
  Users,
  Grid3x3
} from 'lucide-react';
import { toast } from "sonner";
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import TournamentBracket from '@/components/tournament/TournamentBracket';
import PlayerTeamBuilder from '@/components/tournament/PlayerTeamBuilder';
import ManualDrawBuilder from '@/components/tournament/ManualDrawBuilder';
import TournamentDaySchedule from '@/components/tournament/TournamentDaySchedule';
import { generateKnockoutBracket, buildBracketFromOrder } from '@/lib/bracketGenerator';
import { isAno, createAnoInstance } from '@/lib/tournamentAno';
import { isDualGreens } from '@/lib/rinkConfig';

const FORMAT_SIZES = { singles: 1, pairs: 2, triples: 3, fours: 4 };

export default function TournamentEditor() {
  const [searchParams] = useSearchParams();
  const clubId = searchParams.get('clubId');
  const tournamentId = searchParams.get('tournamentId');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  const [user, setUser] = useState(null);
  const [playerSearch, setPlayerSearch] = useState('');
  const [name, setName] = useState('');
  const [tournamentType, setTournamentType] = useState('knockout');
  const [compFormat, setCompFormat] = useState('singles');
  const [season, setSeason] = useState(null);
  const [selectedPlayers, setSelectedPlayers] = useState([]);
  const [playerTeams, setPlayerTeams] = useState([]);
  const [bracket, setBracket] = useState(null);
  const [drawMode, setDrawMode] = useState('random');
  const [schedule, setSchedule] = useState(null);
  const [oneDay, setOneDay] = useState(false);
  const [openDrawQS, setOpenDrawQS] = useState(false);
  const [bookingRinks, setBookingRinks] = useState(false);
  
  // Round robin states
  const [teamCount, setTeamCount] = useState(8);
  const [teams, setTeams] = useState([]);
  const [rinksAvailable, setRinksAvailable] = useState(4);
  const [numGroups, setNumGroups] = useState(2);
  const [teamsPerGroup, setTeamsPerGroup] = useState(4);
  const [qualifiersPerGroup, setQualifiersPerGroup] = useState(2);
  const [groups, setGroups] = useState(null);
  const [fixtures, setFixtures] = useState([]);
  const [knockoutFixtures, setKnockoutFixtures] = useState([]);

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

  const { data: membership } = useQuery({
    queryKey: ['myMembership', clubId, user?.email],
    queryFn: async () => {
      const ms = await base44.entities.ClubMembership.filter({ club_id: clubId, user_email: user.email });
      return ms[0];
    },
    enabled: !!clubId && !!user?.email,
  });

  const { data: existingTournament } = useQuery({
    queryKey: ['tournament', tournamentId],
    queryFn: async () => {
      const ts = await base44.entities.ClubTournament.filter({ id: tournamentId });
      return ts[0];
    },
    enabled: !!tournamentId,
  });

  useEffect(() => {
    if (existingTournament) {
      setName(existingTournament.name);
      setTournamentType(existingTournament.tournament_type || 'knockout');
      setCompFormat(existingTournament.comp_format || 'singles');
      setSeason(existingTournament.season || null);
      setSelectedPlayers(existingTournament.players || []);
      setPlayerTeams(existingTournament.player_teams || []);
      setBracket(existingTournament.bracket || null);
      setSchedule(existingTournament.schedule || null);
      setOneDay(existingTournament.one_day_competition || false);
      setOpenDrawQS(existingTournament.open_draw_quarter_semi || false);
      setTeams(existingTournament.teams || []);
      setRinksAvailable(existingTournament.rinks_available || 4);
      setNumGroups(existingTournament.num_groups || 2);
      setTeamsPerGroup(existingTournament.teams_per_group || 4);
      setQualifiersPerGroup(existingTournament.qualifiers_per_group || 2);
      setGroups(existingTournament.groups || null);
      setFixtures(existingTournament.fixtures || []);
      setKnockoutFixtures(existingTournament.knockout_fixtures || []);
    }
  }, [existingTournament]);

  useEffect(() => {
    const newTeams = Array.from({ length: teamCount }, (_, i) => ({
      id: `team_${i + 1}`,
      name: `Team ${i + 1}`,
      captain: teams[i]?.captain || '',
      group: teams[i]?.group || null
    }));
    setTeams(newTeams);
  }, [teamCount]);

  const { data: members = [] } = useQuery({
    queryKey: ['clubMembers', clubId],
    queryFn: () => base44.entities.ClubMembership.filter({ club_id: clubId, status: 'approved' }),
    enabled: !!clubId,
  });

  const isClubAdmin = membership?.role === 'admin' && membership?.status === 'approved';

  const createMutation = useMutation({
    mutationFn: (data) => base44.functions.invoke('updateClubData', { entity: 'ClubTournament', action: 'create', clubId, data }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['tournaments'] });
      toast.success('Tournament saved');
      const newId = res?.data?.id;
      if (newId) navigate(createPageUrl('TournamentEditor') + `?clubId=${clubId}&tournamentId=${newId}`);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.functions.invoke('updateClubData', { entity: 'ClubTournament', action: 'update', clubId, id, data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tournaments'] });
      queryClient.invalidateQueries({ queryKey: ['tournament', tournamentId] });
      toast.success('Tournament updated');
    },
  });

  if (!isClubAdmin && user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 flex items-center justify-center">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center p-8">
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-red-100 flex items-center justify-center">
            <ShieldAlert className="w-10 h-10 text-red-500" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
          <p className="text-gray-600 mb-6">You need club admin privileges.</p>
          <Link to={createPageUrl('ClubTournaments') + `?clubId=${clubId}`}>
            <Button className="bg-emerald-600 hover:bg-emerald-700">Back to Tournaments</Button>
          </Link>
        </motion.div>
      </div>
    );
  }

  const togglePlayer = (email) => {
    if (selectedPlayers.includes(email)) {
      setSelectedPlayers(selectedPlayers.filter(e => e !== email));
      setPlayerTeams(prev => prev.map(t => t.filter(e => e !== email)).filter(t => t.length > 0));
    } else if (selectedPlayers.length < 64) {
      setSelectedPlayers([...selectedPlayers, email]);
    } else {
      toast.error('Maximum 64 players allowed');
    }
  };

  const addAno = () => {
    if (selectedPlayers.length >= 64) { toast.error('Maximum 64 entries allowed'); return; }
    setSelectedPlayers(prev => [...prev, createAnoInstance()]);
  };

  const removeAno = (anoInstance) => {
    setSelectedPlayers(prev => prev.filter(e => e !== anoInstance));
    setPlayerTeams(prev => prev.map(t => t.filter(e => e !== anoInstance)).filter(t => t.length > 0));
  };

  const resolveName = (email) => {
    if (isAno(email)) return 'ANO';
    const m = members.find(mem => mem.user_email === email);
    if (!m) return email;
    if (m.user_name) return m.user_name;
    if (m.first_name || m.surname) return [m.first_name, m.surname].filter(Boolean).join(' ');
    return email;
  };

  const getMemberName = (entry) => {
    if (!entry) return '';
    return entry.split('|').map(resolveName).join(' / ');
  };

  const getDrawEntries = () => {
    const teamSize = FORMAT_SIZES[compFormat];
    if (teamSize === 1) return selectedPlayers;
    return playerTeams.filter(t => t.length === teamSize).map(t => t.join('|'));
  };

  const buildDaySchedule = (bracketData, rinks, startTime, minutesPerRound) => {
    const rink_assignments = {};
    bracketData.rounds.forEach((round) => {
      round.forEach((match, matchIndex) => {
        rink_assignments[match.id] = (matchIndex % rinks) + 1;
      });
    });
    return { rinks_available: rinks, start_time: startTime, minutes_per_round: minutesPerRound, rink_assignments };
  };

  const defaultRinks = schedule?.rinks_available || club?.rink_count || 4;
  const defaultStartTime = schedule?.start_time || '10:00';
  const defaultMinutesPerRound = schedule?.minutes_per_round ?? 60;

  const applyBracket = (newBracket) => {
    setBracket(newBracket);
    setSchedule(buildDaySchedule(newBracket, defaultRinks, defaultStartTime, defaultMinutesPerRound));
  };

  const generateBracket = () => {
    const entries = getDrawEntries();
    const teamSize = FORMAT_SIZES[compFormat];
    
    if (entries.length < 2) {
      toast.error(teamSize > 1 ? `Complete at least 2 teams of ${teamSize} players` : 'Select at least 2 players');
      return;
    }

    applyBracket(generateKnockoutBracket(entries));
    toast.success('Bracket generated!');
  };

  const buildManualDraw = (orderedSlots) => {
    applyBracket(buildBracketFromOrder(orderedSlots));
    toast.success('Draw built!');
  };

  const randomizeGroups = () => {
    if (teams.some(t => !t.captain.trim())) { toast.error('Please enter all team captains first'); return; }
    if (teamCount !== numGroups * teamsPerGroup) {
      toast.error(`Teams (${teamCount}) must equal Groups (${numGroups}) × Teams per Group (${teamsPerGroup})`);
      return;
    }
    const shuffled = [...teams].sort(() => Math.random() - 0.5);
    const newGroups = {};
    for (let i = 0; i < numGroups; i++) newGroups[String.fromCharCode(65 + i)] = [];
    shuffled.forEach((team, idx) => {
      const groupLetter = String.fromCharCode(65 + Math.floor(idx / teamsPerGroup));
      newGroups[groupLetter].push(team.id);
      team.group = groupLetter;
    });
    setGroups(newGroups);
    setTeams([...teams]);
    toast.success('Groups randomized!');
  };

  const generateRoundRobin = () => {
    if (!groups) { toast.error('Please randomize groups first'); return; }
    const matchesPerRound = (teamsPerGroup / 2) * numGroups;
    if (matchesPerRound > rinksAvailable) {
      toast.error(`Not enough rinks! Need ${matchesPerRound} per round, but only ${rinksAvailable} available`);
      return;
    }
    const allFixtures = [];
    const roundsData = {};
    Object.entries(groups).forEach(([groupLetter, teamIds]) => {
      const groupTeams = teams.filter(t => teamIds.includes(t.id));
      const teamList = [...groupTeams];
      if (teamList.length % 2 === 1) teamList.push({ id: 'bye', captain: 'BYE' });
      const totalRounds = teamList.length - 1;
      const rounds = [];
      for (let round = 0; round < totalRounds; round++) {
        const roundMatches = [];
        for (let i = 0; i < teamList.length / 2; i++) {
          const t1 = teamList[i], t2 = teamList[teamList.length - 1 - i];
          if (t1.id !== 'bye' && t2.id !== 'bye') roundMatches.push({ team1_id: t1.id, team2_id: t2.id, group: groupLetter });
        }
        rounds.push(roundMatches);
        const temp = teamList[1];
        for (let i = 1; i < teamList.length - 1; i++) teamList[i] = teamList[i + 1];
        teamList[teamList.length - 1] = temp;
      }
      roundsData[groupLetter] = rounds;
    });
    const maxRounds = Math.max(...Object.values(roundsData).map(r => r.length));
    const teamRinkUsage = {};
    teams.forEach(t => (teamRinkUsage[t.id] = new Set()));
    let fixtureId = 0;
    const allFixturesFinal = [];
    for (let roundIdx = 0; roundIdx < maxRounds; roundIdx++) {
      const roundMatches = [];
      Object.values(roundsData).forEach(rounds => { if (rounds[roundIdx]) roundMatches.push(...rounds[roundIdx]); });
      roundMatches.forEach(match => {
        let assignedRink = null;
        for (let rink = 1; rink <= rinksAvailable; rink++) {
          if (!teamRinkUsage[match.team1_id].has(rink) && !teamRinkUsage[match.team2_id].has(rink)) { assignedRink = rink; break; }
        }
        if (!assignedRink) {
          let minUsage = Infinity;
          for (let rink = 1; rink <= rinksAvailable; rink++) {
            const usage = (teamRinkUsage[match.team1_id].has(rink) ? 1 : 0) + (teamRinkUsage[match.team2_id].has(rink) ? 1 : 0);
            if (usage < minUsage) { minUsage = usage; assignedRink = rink; }
          }
        }
        teamRinkUsage[match.team1_id].add(assignedRink);
        teamRinkUsage[match.team2_id].add(assignedRink);
        allFixturesFinal.push({ id: `fixture_${fixtureId++}`, round: `Round ${roundIdx + 1}`, team1_id: match.team1_id, team2_id: match.team2_id, group: match.group, rink: assignedRink, team1_score: null, team2_score: null, winner_id: null });
      });
    }
    setFixtures(allFixturesFinal);
    const totalQualifiers = numGroups * qualifiersPerGroup;
    const stageNamesByQualifiers = { 32: 'Round of 32', 16: 'Round of 16', 8: 'Quarter Final', 4: 'Semi Final' };
    const knockoutStage = [];
    let stageQualifiers = 32;
    while (stageQualifiers >= 4) {
      if (totalQualifiers >= stageQualifiers) knockoutStage.push({ round: stageNamesByQualifiers[stageQualifiers], matches: stageQualifiers / 2 });
      stageQualifiers /= 2;
    }
    knockoutStage.push({ round: 'Final', matches: 1 });
    let knockoutId = 0;
    const knockoutList = [];
    knockoutStage.forEach(stage => {
      for (let i = 0; i < stage.matches; i++) knockoutList.push({ id: `knockout_${knockoutId++}`, round: stage.round, team1_id: null, team2_id: null, rink: null, team1_score: null, team2_score: null, winner_id: null });
    });
    setKnockoutFixtures(knockoutList);
    toast.success('Round robin fixtures generated!');
  };

  const handleSave = async (publish = false) => {
    if (!name.trim()) { toast.error('Please enter a tournament name'); return; }
    if (tournamentType === 'knockout' && !bracket && !publish) { toast.error('Please generate a bracket first'); return; }
    if (tournamentType === 'round_robin' && fixtures.length === 0 && publish) { toast.error('Please generate fixtures first'); return; }

    const data = {
      club_id: clubId,
      name: name.trim(),
      tournament_type: tournamentType,
      season: season || null,
      one_day_competition: tournamentType === 'knockout' ? oneDay : false,
      open_draw_quarter_semi: tournamentType === 'knockout' ? openDrawQS : false,
      ...(tournamentType === 'knockout' ? {
        comp_format: compFormat,
        players: selectedPlayers,
        player_teams: playerTeams,
        bracket,
        schedule: oneDay && bracket ? (schedule || buildDaySchedule(bracket, defaultRinks, defaultStartTime, defaultMinutesPerRound)) : null
      } : {
        teams, rinks_available: rinksAvailable, num_groups: numGroups,
        teams_per_group: teamsPerGroup, qualifiers_per_group: qualifiersPerGroup,
        groups, fixtures, knockout_fixtures: knockoutFixtures
      }),
      status: publish ? 'published' : 'draft'
    };

    if (tournamentId) {
      await updateMutation.mutateAsync({ id: tournamentId, data });
      if (publish) navigate(createPageUrl('ClubTournaments') + `?clubId=${clubId}`);
    } else {
      createMutation.mutate(data);
    }
  };

  const handleBookRinks = async () => {
    const currentSchedule = schedule || (bracket ? buildDaySchedule(bracket, defaultRinks, defaultStartTime, defaultMinutesPerRound) : null);
    if (!tournamentId) { toast.error('Save the tournament first, then book the rinks'); return; }
    if (!currentSchedule?.date) { toast.error('Choose the day of the competition first'); return; }

    setBookingRinks(true);
    try {
      // Save the latest draw and schedule so the booking uses them
      await updateMutation.mutateAsync({
        id: tournamentId,
        data: {
          bracket,
          schedule: currentSchedule,
          one_day_competition: true,
          open_draw_quarter_semi: openDrawQS,
          comp_format: compFormat,
          players: selectedPlayers,
          player_teams: playerTeams,
        },
      });

      const res = await base44.functions.invoke('bookTournamentRinks', { clubId, tournamentId });
      const result = res?.data || {};
      if (result.success) {
        const count = result.bookings?.length || 0;
        toast.success(`Booked ${count} rink${count === 1 ? '' : 's'} for the competition day`);
      } else if (result.clashes?.length) {
        toast.error(`Rink ${result.clashes.map((c) => c.rink).join(', ')} is already booked at that time`);
      } else {
        toast.error(result.error || 'Could not book the rinks');
      }
    } catch (err) {
      toast.error(err?.message || 'Could not book the rinks');
    } finally {
      setBookingRinks(false);
    }
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;
  const teamSize = FORMAT_SIZES[compFormat];
  const completedTeams = playerTeams.filter(t => t.length === teamSize);

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <Link to={createPageUrl('ClubTournaments') + `?clubId=${clubId}`} className="inline-flex items-center text-gray-600 hover:text-gray-900 mb-4">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Tournaments
          </Link>
          <h1 className="text-3xl font-bold text-gray-900">{tournamentId ? 'Edit Tournament' : 'New Tournament'}</h1>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pb-8">
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  Tournament Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Tournament Name *</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Club Championship 2024" />
                </div>

                <div>
                  <Label>Tournament Type</Label>
                  <select value={tournamentType} onChange={(e) => setTournamentType(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm">
                    <option value="knockout">Knockout</option>
                    <option value="round_robin">Round Robin</option>
                  </select>
                </div>

                {isDualGreens(club) && (
                  <div>
                    <Label>Green</Label>
                    <select
                      value={season || (club?.season === 'outdoor' ? 'outdoor' : 'indoor')}
                      onChange={(e) => setSeason(e.target.value)}
                      className="w-full h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
                    >
                      <option value="indoor">Indoor</option>
                      <option value="outdoor">Outdoor</option>
                    </select>
                  </div>
                )}

                {tournamentType === 'knockout' && (
                  <>
                    <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
                      <div>
                        <Label htmlFor="one-day" className="cursor-pointer">One day competition</Label>
                        <p className="text-xs text-gray-500">Played in one session, with each game scheduled on a rink.</p>
                      </div>
                      <Switch id="one-day" checked={oneDay} onCheckedChange={setOneDay} />
                    </div>
                    <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
                      <div>
                        <Label htmlFor="open-draw" className="cursor-pointer">Open draw for quarter finals and semi finals</Label>
                        <p className="text-xs text-gray-500">These rounds are drawn openly from the players left in, instead of following the bracket.</p>
                      </div>
                      <Switch id="open-draw" checked={openDrawQS} onCheckedChange={setOpenDrawQS} />
                    </div>
                  </>
                )}

                {tournamentType === 'knockout' ? (
                  <>
                    <div>
                      <Label>Competition Format</Label>
                      <select
                        value={compFormat}
                        onChange={(e) => { const fmt = e.target.value; setCompFormat(fmt); setBracket(null); setPlayerTeams([]); if (fmt === 'singles') setSelectedPlayers(prev => prev.filter(p => !isAno(p))); }}
                        className="w-full h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
                      >
                        <option value="singles">Singles</option>
                        <option value="pairs">Pairs</option>
                        <option value="triples">Triples</option>
                        <option value="fours">Fours</option>
                      </select>
                    </div>

                    <div>
                      <Label className="flex items-center gap-2 mb-2">
                        <Users className="w-4 h-4" />
                        Select Players ({selectedPlayers.length})
                      </Label>
                      <Input
                        placeholder="Search members..."
                        value={playerSearch}
                        onChange={(e) => setPlayerSearch(e.target.value)}
                        className="mb-2 text-sm"
                      />
                      <div className="max-h-48 overflow-y-auto border rounded-lg p-2 space-y-1">
                        {compFormat !== 'singles' && (
                          <>
                            <div className="flex items-center gap-2 p-2 hover:bg-amber-50 rounded cursor-pointer border-b border-amber-100" onClick={addAno}>
                              <div className="w-4 h-4 flex-shrink-0 rounded border-2 border-amber-400 bg-amber-100 flex items-center justify-center text-amber-600 text-xs font-bold">+</div>
                              <span className="text-sm font-medium text-amber-700">ANO <span className="text-xs font-normal text-amber-500">(add name later — tap to add another)</span></span>
                            </div>
                            {selectedPlayers.filter(isAno).length > 0 && (
                              <div className="flex flex-wrap gap-1 pb-2 border-b">
                                {selectedPlayers.filter(isAno).map((ano, i) => (
                                  <span key={ano} className="text-xs px-2 py-1 bg-amber-100 border border-amber-300 rounded text-amber-800 flex items-center gap-1">
                                    ANO #{i + 1}
                                    <button type="button" onClick={(e) => { e.stopPropagation(); removeAno(ano); }} className="text-amber-500 hover:text-amber-700 font-bold">✕</button>
                                  </span>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                        {members.filter(m => {
                          if (!playerSearch) return true;
                          const name = m.user_name || m.user_email || '';
                          return name.toLowerCase().includes(playerSearch.toLowerCase());
                        }).map(member => (
                          <div key={member.id} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded cursor-pointer" onClick={() => togglePlayer(member.user_email)}>
                            <Checkbox checked={selectedPlayers.includes(member.user_email)} onCheckedChange={() => togglePlayer(member.user_email)} />
                            <span className="text-sm">{member.user_name}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {compFormat !== 'singles' && selectedPlayers.length > 0 && (
                      <div>
                        <Label className="flex items-center gap-2 mb-2">
                          Group into {compFormat} ({teamSize} per team)
                          {completedTeams.length >= 2 && (
                            <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-xs">{completedTeams.length} teams ready</Badge>
                          )}
                        </Label>
                        <PlayerTeamBuilder
                          players={selectedPlayers}
                          teamSize={teamSize}
                          getMemberName={resolveName}
                          teams={playerTeams}
                          onChange={setPlayerTeams}
                        />
                      </div>
                    )}

                    <div>
                      <Label>Draw Method</Label>
                      <select
                        value={drawMode}
                        onChange={(e) => setDrawMode(e.target.value)}
                        className="w-full h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
                      >
                        <option value="random">Random draw</option>
                        <option value="manual">Manual draw</option>
                      </select>
                    </div>

                    {drawMode === 'random' && (
                      <Button
                        onClick={generateBracket}
                        variant="outline"
                        className="w-full"
                        disabled={compFormat === 'singles' ? selectedPlayers.length < 2 : completedTeams.length < 2}
                      >
                        <Shuffle className="w-4 h-4 mr-2" />
                        Generate Draw
                      </Button>
                    )}
                  </>
                ) : (
                  <>
                    <div>
                      <Label>Number of Teams</Label>
                      <select value={teamCount} onChange={(e) => { const val = Number(e.target.value); setTeamCount(val); const defaults = { 8: [2, 4], 12: [3, 4], 16: [4, 4], 24: [4, 6], 32: [4, 8], 40: [5, 8], 48: [6, 8], 56: [7, 8], 64: [8, 8] }; if (defaults[val]) { setNumGroups(defaults[val][0]); setTeamsPerGroup(defaults[val][1]); } }} className="w-full h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm">
                        {[4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 56, 64].map(n => <option key={n} value={n}>{n} Teams</option>)}
                      </select>
                    </div>
                    <div>
                      <Label>Number of Groups</Label>
                      <select value={numGroups} onChange={(e) => setNumGroups(Number(e.target.value))} className="w-full h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm">
                        {[2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={n}>{n} Groups</option>)}
                      </select>
                    </div>
                    <div>
                      <Label>Teams Per Group</Label>
                      <select value={teamsPerGroup} onChange={(e) => setTeamsPerGroup(Number(e.target.value))} className="w-full h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm">
                        {[3, 4, 5, 6, 8].map(n => <option key={n} value={n}>{n} Teams</option>)}
                      </select>
                    </div>
                    <div>
                      <Label>Team Captains</Label>
                      <div className="max-h-48 overflow-y-auto border rounded-lg p-2 space-y-2">
                        {teams.map((team, idx) => (
                          <Input key={team.id} value={team.captain} onChange={(e) => { const t = [...teams]; t[idx].captain = e.target.value; setTeams(t); }} placeholder={`Team ${idx + 1} Captain`} className="text-sm" />
                        ))}
                      </div>
                    </div>
                    <div>
                      <Label>Number of Rinks</Label>
                      <select value={rinksAvailable} onChange={(e) => setRinksAvailable(Number(e.target.value))} className="w-full h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm">
                        {[2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={n}>{n} Rinks</option>)}
                      </select>
                    </div>
                    <div>
                      <Label>Qualifiers Per Group</Label>
                      <select value={qualifiersPerGroup} onChange={(e) => setQualifiersPerGroup(Number(e.target.value))} className="w-full h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm">
                        <option value={1}>1 Per Group</option>
                        <option value={2}>2 Per Group</option>
                      </select>
                    </div>
                    <Button onClick={randomizeGroups} variant="outline" className="w-full" disabled={teams.some(t => !t.captain.trim())}>
                      <Grid3x3 className="w-4 h-4 mr-2" />Randomize Groups
                    </Button>
                    <Button onClick={generateRoundRobin} variant="outline" className="w-full" disabled={!groups}>
                      <Shuffle className="w-4 h-4 mr-2" />Generate Round Robin
                    </Button>
                  </>
                )}

                <div className="pt-4 space-y-2 border-t">
                  <Button onClick={() => handleSave(false)} variant="outline" className="w-full" disabled={isSaving || !name.trim()}>
                    {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                    Save Draft
                  </Button>
                  <Button
                    onClick={() => handleSave(true)}
                    className="w-full bg-emerald-600 hover:bg-emerald-700"
                    disabled={isSaving || !name.trim() || (tournamentType === 'knockout' && !bracket) || (tournamentType === 'round_robin' && fixtures.length === 0)}
                  >
                    {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                    Publish
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }} className="lg:col-span-2">
            {tournamentType === 'knockout' ? (
              <div className="space-y-6">
                {drawMode === 'manual' && (
                  <ManualDrawBuilder
                    entries={getDrawEntries()}
                    getEntryName={getMemberName}
                    onBuild={buildManualDraw}
                  />
                )}
                {bracket ? (
                  <>
                    <TournamentBracket
                      bracket={bracket}
                      getMemberName={getMemberName}
                      onUpdateBracket={setBracket}
                      editable={true}
                      isAdmin={true}
                      members={members}
                      openDraw={openDrawQS}
                    />
                    {oneDay && (
                      <TournamentDaySchedule
                        bracket={bracket}
                        schedule={schedule || buildDaySchedule(bracket, defaultRinks, defaultStartTime, defaultMinutesPerRound)}
                        onChange={setSchedule}
                        getMemberName={getMemberName}
                        tournamentId={tournamentId}
                        onBookRinks={handleBookRinks}
                        booking={bookingRinks}
                        openDraw={openDrawQS}
                      />
                    )}
                  </>
                ) : drawMode === 'random' ? (
                  <Card>
                    <CardContent className="py-12 text-center text-gray-500">
                      <Trophy className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                      <p>Select players and generate the draw to see the bracket</p>
                    </CardContent>
                  </Card>
                ) : null}
              </div>
            ) : (
              <div className="space-y-6">
                {groups && (
                  <Card>
                    <CardHeader><CardTitle>Groups</CardTitle></CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {Object.entries(groups).map(([letter, teamIds]) => (
                          <div key={letter} className="border rounded-lg p-4">
                            <h3 className="font-semibold text-lg mb-2">Group {letter}</h3>
                            <div className="space-y-1">
                              {teamIds.map(teamId => {
                                const team = teams.find(t => t.id === teamId);
                                return <div key={teamId} className="text-sm">{team?.name}: {team?.captain}</div>;
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
                {fixtures.length > 0 && (
                  <Card>
                    <CardHeader><CardTitle>Group Stage Fixtures</CardTitle></CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {Object.keys(groups || {}).map(groupLetter => {
                          const groupFixtures = fixtures.filter(f => f.group === groupLetter);
                          return (
                            <div key={groupLetter}>
                              <h4 className="font-semibold mb-2">Group {groupLetter}</h4>
                              <div className="space-y-2">
                                {groupFixtures.map(fixture => {
                                  const team1 = teams.find(t => t.id === fixture.team1_id);
                                  const team2 = teams.find(t => t.id === fixture.team2_id);
                                  return (
                                    <div key={fixture.id} className="flex items-center justify-between border rounded p-2 text-sm">
                                      <span>{team1?.captain} vs {team2?.captain}</span>
                                      <Badge variant="outline">Rink {fixture.rink}</Badge>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                )}
                {knockoutFixtures.length > 0 && (
                  <Card>
                    <CardHeader><CardTitle>Knockout Stage</CardTitle></CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {[...new Set(knockoutFixtures.map(f => f.round))].map(round => {
                          const roundFixtures = knockoutFixtures.filter(f => f.round === round);
                          if (roundFixtures.length === 0) return null;
                          return (
                            <div key={round}>
                              <h4 className="font-semibold mb-2">{round}</h4>
                              <div className="space-y-2">
                                {roundFixtures.map((fixture, idx) => (
                                  <div key={fixture.id} className="border rounded p-2 text-sm">Match {idx + 1}: TBD vs TBD</div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                )}
                {!groups && fixtures.length === 0 && (
                  <Card>
                    <CardContent className="py-12 text-center text-gray-500">
                      <Trophy className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                      <p>Set up teams and generate fixtures to see the tournament structure</p>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}