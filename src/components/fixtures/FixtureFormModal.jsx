import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { FIXTURE_GENDER_OPTIONS, fixtureGender } from '@/lib/fixtureGender';

export default function FixtureFormModal({ open, onClose, fixture, competitions, clubId, onSaved }) {
  const emptyFixture = { competition_id: '', gender: 'mixed', date: '', time: '', finish_time: '', opponent: '', venue: 'Home', notes: '', broadcast: false };
  const [formData, setFormData] = useState(emptyFixture);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (fixture) {
      setFormData({
        competition_id: fixture.competition_id || '',
        gender: fixtureGender(fixture.gender),
        date: fixture.date || '',
        time: fixture.time || '',
        finish_time: fixture.finish_time || '',
        opponent: fixture.opponent || '',
        venue: fixture.venue || 'Home',
        notes: fixture.notes || '',
        broadcast: fixture.broadcast === true,
      });
    } else {
      setFormData(emptyFixture);
    }
  }, [fixture, open]);

  const handleSave = async () => {
    if (!formData.competition_id || !formData.date || !formData.time || !formData.venue) {
      toast.error('Please fill in all required fields');
      return;
    }
    setSaving(true);
    try {
      if (fixture) {
        const res = await base44.functions.invoke('updateFixture', { fixtureId: fixture.id, club_id: clubId, updates: formData });
        if (res.data.success) {
          toast.success('Fixture updated');
          onSaved();
          onClose();
        }
      } else {
        const res = await base44.functions.invoke('createFixture', { ...formData, club_id: clubId });
        if (res.data.success) {
          if (!res.data.draftSelectionCreated) {
            toast.warning(res.data.selectionMessage || 'Fixture created, but the draft selection could not be generated');
          } else {
            toast.success('Fixture created — draft selection added to Drafts');
          }
          onSaved();
          onClose();
        }
      }
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to save fixture');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{fixture ? 'Edit Fixture' : 'Add Fixture'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div>
            <Label>Competition</Label>
            <Select
              value={formData.competition_id}
              onValueChange={(v) => {
                // Default the fixture's gender to the match type's, still editable
                const comp = competitions.find(c => c.id === v);
                setFormData({ ...formData, competition_id: v, gender: fixtureGender(comp?.gender) });
              }}
            >
              <SelectTrigger><SelectValue placeholder="Select competition" /></SelectTrigger>
              <SelectContent>
                {(() => {
                  const clubComps = competitions.filter(c => c.club_id);
                  const platformComps = competitions.filter(c => !c.club_id);
                  return (
                    <>
                      {clubComps.length > 0 && (
                        <SelectGroup>
                          <SelectLabel>Club Competitions</SelectLabel>
                          {clubComps.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                        </SelectGroup>
                      )}
                      {platformComps.length > 0 && (
                        <SelectGroup>
                          <SelectLabel>Platform Competitions</SelectLabel>
                          {platformComps.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                        </SelectGroup>
                      )}
                    </>
                  );
                })()}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Open to</Label>
            <Select value={formData.gender} onValueChange={(v) => setFormData({ ...formData, gender: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {FIXTURE_GENDER_OPTIONS.map(option => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-gray-500 mt-1">Sets who can sign up and who appears in the team selection dropdown.</p>
          </div>
          <div>
            <Label>Opponent (optional)</Label>
            <Input value={formData.opponent} onChange={(e) => setFormData({ ...formData, opponent: e.target.value })} placeholder="e.g. Bramley BC" />
          </div>
          <div>
            <Label>Date</Label>
            <Input type="date" value={formData.date} onChange={(e) => setFormData({ ...formData, date: e.target.value })} />
          </div>
          <div>
            <Label>Time</Label>
            <Input type="time" value={formData.time} onChange={(e) => setFormData({ ...formData, time: e.target.value })} />
          </div>
          <div>
            <Label>Finish Time (optional)</Label>
            <Input type="time" value={formData.finish_time} onChange={(e) => setFormData({ ...formData, finish_time: e.target.value })} />
            <p className="text-xs text-gray-500 mt-1">If set, rinks will be booked for all sessions between start and finish time.</p>
          </div>
          <div>
            <Label>Venue</Label>
            <Select value={formData.venue} onValueChange={(v) => setFormData({ ...formData, venue: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Home">Home</SelectItem>
                <SelectItem value="Away">Away</SelectItem>
                <SelectItem value="Home & Away">Home & Away</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Notes (optional)</Label>
            <Textarea value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} rows={2} />
          </div>
          <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
            <div className="min-w-0">
              <Label htmlFor="broadcast-switch" className="cursor-pointer">Broadcast to members for sign-up</Label>
              <p className="text-xs text-gray-500 mt-1">Members will see this fixture on their dashboard and can say they're available.</p>
            </div>
            <Switch
              id="broadcast-switch"
              checked={formData.broadcast}
              onCheckedChange={(v) => setFormData({ ...formData, broadcast: v })}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}