import React, { useEffect, useMemo, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Eye, EyeOff, Loader2, Pencil, Plus, Trash2, Trophy, Users } from 'lucide-react';
import { toast } from 'sonner';
import CompetitionFormDialog from '@/components/selection/CompetitionFormDialog';
import useClubCompetitions from '@/hooks/useClubCompetitions';
import { useConfirm } from '@/lib/ConfirmContext';

/**
 * Which match types the member wants to be considered for.
 * Each switch saves on its own; saves run one at a time and always write the
 * latest selection, so quick toggles never duplicate the record or overwrite
 * each other.
 */
export default function MatchTypesSection({ clubId, userEmail, memberName, club, isClubAdmin, isSelectorOrAdmin }) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();

  const {
    clubCompetitions: clubComps,
    platformCompetitions: platformComps,
    createCompetition,
    updateCompetition,
    deleteCompetition,
  } = useClubCompetitions(clubId);

  const { data: myInterest, isLoading: loadingInterest } = useQuery({
    queryKey: ['myCompetitionInterest', clubId, userEmail],
    queryFn: async () => {
      const interests = await base44.entities.CompetitionInterest.filter({ club_id: clubId, user_email: userEmail });
      return interests[0] || null;
    },
    enabled: !!clubId && !!userEmail,
  });

  const { data: allInterests = [] } = useQuery({
    queryKey: ['allCompetitionInterests', clubId],
    queryFn: () => base44.entities.CompetitionInterest.filter({ club_id: clubId }),
    enabled: !!clubId && !!isSelectorOrAdmin,
  });

  const [selectedIds, setSelectedIds] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [showCompForm, setShowCompForm] = useState(false);
  const [editingComp, setEditingComp] = useState(null);
  const [showSummary, setShowSummary] = useState(false);
  const [summaryCompId, setSummaryCompId] = useState('');

  const interestIdRef = useRef(null);
  const savedIdsRef = useRef([]);
  const selectedRef = useRef([]);
  const pendingIdsRef = useRef(null);
  const flushingRef = useRef(false);

  const applySelection = (ids) => {
    selectedRef.current = ids;
    setSelectedIds(ids);
  };

  // Load saved preferences once, then never let a background refetch fight the switches
  useEffect(() => {
    if (loaded || loadingInterest) return;
    const ids = myInterest?.competition_ids || [];
    interestIdRef.current = myInterest?.id || null;
    savedIdsRef.current = ids;
    applySelection(ids);
    setLoaded(true);
  }, [loaded, loadingInterest, myInterest]);

  const persist = async (ids) => {
    const payload = { competition_ids: ids, submitted_date: new Date().toISOString() };
    if (interestIdRef.current) {
      await base44.entities.CompetitionInterest.update(interestIdRef.current, payload);
      return;
    }
    const created = await base44.entities.CompetitionInterest.create({
      club_id: clubId,
      user_email: userEmail,
      member_name: memberName,
      ...payload,
    });
    interestIdRef.current = created?.id || null;
  };

  // Saves run one at a time and always write the latest selection
  const flush = async () => {
    if (flushingRef.current) return;
    flushingRef.current = true;
    try {
      while (pendingIdsRef.current) {
        const ids = pendingIdsRef.current;
        pendingIdsRef.current = null;
        try {
          await persist(ids);
          savedIdsRef.current = ids;
          toast.success('Match types updated');
          queryClient.invalidateQueries({ queryKey: ['allCompetitionInterests', clubId] });
        } catch (error) {
          pendingIdsRef.current = null;
          applySelection(savedIdsRef.current);
          toast.error(error?.response?.data?.error || 'Could not save your match types');
          break;
        }
      }
    } finally {
      flushingRef.current = false;
    }
  };

  const handleToggle = (compId, next) => {
    if (!loaded) return;
    const current = selectedRef.current;
    const ids = next
      ? (current.includes(compId) ? current : [...current, compId])
      : current.filter(id => id !== compId);
    applySelection(ids);
    pendingIdsRef.current = ids;
    flush();
  };

  const excludedIds = club?.excluded_platform_competition_ids || [];
  const visiblePlatformComps = platformComps.filter(c => !excludedIds.includes(c.id));
  const hiddenPlatformComps = platformComps.filter(c => excludedIds.includes(c.id));
  const allCompetitions = [...clubComps, ...visiblePlatformComps];

  const summaryMembers = useMemo(
    () => (summaryCompId ? allInterests.filter(ci => (ci.competition_ids || []).includes(summaryCompId)) : []),
    [allInterests, summaryCompId]
  );

  const handleCompSave = async (formData) => {
    try {
      if (editingComp) {
        await updateCompetition.mutateAsync({ id: editingComp.id, data: formData });
      } else {
        await createCompetition.mutateAsync(formData);
      }
      setShowCompForm(false);
      setEditingComp(null);
    } catch {
      // the shared hook shows the error toast
    }
  };

  const handleCompDelete = async (comp) => {
    const ok = await confirm({
      title: 'Delete competition?',
      description: `"${comp.name}" is removed from match selection and from members' availability choices.`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await deleteCompetition.mutateAsync(comp.id);
    } catch {
      // the shared hook shows the error toast
    }
  };

  const handleTogglePlatformExclusion = async (comp, hide) => {
    const current = club?.excluded_platform_competition_ids || [];
    const updated = hide ? [...current, comp.id] : current.filter(id => id !== comp.id);
    try {
      await base44.functions.invoke('updateClubSettings', { clubId, updates: { excluded_platform_competition_ids: updated } });
      toast.success(hide ? 'Competition hidden from your club' : 'Competition restored');
      queryClient.invalidateQueries({ queryKey: ['club', clubId] });
    } catch (error) {
      toast.error('Failed to update');
    }
  };

  const renderSwitch = (comp) => (
    <Switch
      checked={selectedIds.includes(comp.id)}
      onCheckedChange={(checked) => handleToggle(comp.id, checked)}
      disabled={!loaded}
      aria-label={`Consider me for ${comp.name}`}
    />
  );

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Trophy className="w-4 h-4 text-emerald-600" />
            Match types
          </CardTitle>
          <div className="flex items-center gap-2">
            {loadingInterest && <Loader2 className="w-4 h-4 animate-spin text-gray-400" />}
            {isSelectorOrAdmin && (
              <Button variant="outline" size="sm" onClick={() => setShowSummary(true)}>
                <Users className="w-4 h-4 mr-1" />Summary
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-1">
        {allCompetitions.length === 0 ? (
          <p className="text-sm text-gray-500 py-4 text-center">No match types available yet.</p>
        ) : allCompetitions.map(comp => (
          <div key={comp.id} className="flex items-center gap-3 py-2 border-b last:border-b-0">
            <div className="flex-1 min-w-0">
              <span className="text-sm font-medium">{comp.name}</span>
              <div className="flex items-center gap-1.5 mt-0.5">
                {comp.season && <Badge variant="outline" className="text-xs capitalize">{comp.season}</Badge>}
                {comp.gender && comp.gender !== 'mixed' && <Badge variant="outline" className="text-xs capitalize">{comp.gender}</Badge>}
                {comp.age_group && comp.age_group !== 'n/a' && <Badge variant="outline" className="text-xs uppercase">{comp.age_group}</Badge>}
              </div>
            </div>
            {isClubAdmin && (
              <div className="flex gap-1">
                {comp.club_id ? (
                  <>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setEditingComp(comp); setShowCompForm(true); }} aria-label="Edit competition">
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-red-500" onClick={() => handleCompDelete(comp)} aria-label="Delete competition">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </>
                ) : (
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-gray-500" onClick={() => handleTogglePlatformExclusion(comp, true)} title="Hide from your club">
                    <EyeOff className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            )}
            {renderSwitch(comp)}
          </div>
        ))}

        {isClubAdmin && (
          <div className="pt-3">
            <Button onClick={() => { setEditingComp(null); setShowCompForm(true); }} size="sm" variant="outline">
              <Plus className="w-4 h-4 mr-2" /> Add Competition
            </Button>
          </div>
        )}
      </CardContent>

      {isClubAdmin && hiddenPlatformComps.length > 0 && (
        <CardContent className="border-t pt-4">
          <p className="text-sm text-gray-500 mb-2">Hidden Platform Competitions</p>
          <div className="space-y-1">
            {hiddenPlatformComps.map(comp => (
              <div key={comp.id} className="flex items-center justify-between py-2 border-b last:border-b-0">
                <span className="text-sm text-gray-500">{comp.name}</span>
                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleTogglePlatformExclusion(comp, false)} title="Restore to your club">
                  <Eye className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      )}

      <CompetitionFormDialog
        open={showCompForm}
        onClose={() => { setShowCompForm(false); setEditingComp(null); }}
        competition={editingComp}
        onSaved={handleCompSave}
      />

      <Dialog open={showSummary} onOpenChange={setShowSummary}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Competition Interest Summary</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Select value={summaryCompId} onValueChange={setSummaryCompId}>
              <SelectTrigger><SelectValue placeholder="Select a competition" /></SelectTrigger>
              <SelectContent>
                {allCompetitions.map(comp => (
                  <SelectItem key={comp.id} value={comp.id}>{comp.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {summaryCompId && (
              <div>
                {summaryMembers.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-4">No members have selected this competition yet.</p>
                ) : (
                  <>
                    <div className="space-y-1 max-h-60 overflow-y-auto">
                      {summaryMembers.map(ci => (
                        <div key={ci.id} className="flex items-center justify-between py-2 px-3 rounded-lg bg-gray-50">
                          <span className="text-sm font-medium">{ci.member_name || ci.user_email}</span>
                          <span className="text-xs text-gray-500">{ci.user_email}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-sm font-medium mt-3 pt-3 border-t">
                      Total: {summaryMembers.length} member{summaryMembers.length !== 1 ? 's' : ''}
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}