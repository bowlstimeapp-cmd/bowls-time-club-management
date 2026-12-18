import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, Save } from 'lucide-react';

const BASE_COMPETITION_TYPES = ['Club', 'County', 'National', 'Roll-up', 'Other'];

export default function EditBookingDetailsModal({ open, onClose, booking, club, onSave, isLoading }) {
  const [competitionType, setCompetitionType] = useState('');
  const [competitionOther, setCompetitionOther] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (booking) {
      setCompetitionType(booking.competition_type || '');
      setCompetitionOther(booking.competition_other || '');
      setNotes(booking.notes || '');
    }
  }, [booking]);

  if (!booking) return null;

  const competitionTypes = club?.open_rollups
    ? [...BASE_COMPETITION_TYPES.slice(0, 4), 'Private Roll-up', ...BASE_COMPETITION_TYPES.slice(4)]
    : BASE_COMPETITION_TYPES;

  const handleSave = () => {
    onSave({
      competition_type: competitionType || null,
      competition_other: competitionType === 'Other' ? competitionOther.trim() : '',
      notes: notes.trim(),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Booking</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>Competition Type</Label>
            <Select value={competitionType} onValueChange={setCompetitionType}>
              <SelectTrigger>
                <SelectValue placeholder="Select a type" />
              </SelectTrigger>
              <SelectContent>
                {competitionTypes.map(type => (
                  <SelectItem key={type} value={type}>{type}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {competitionType === 'Other' && (
            <div>
              <Label>Describe the competition</Label>
              <Input
                value={competitionOther}
                onChange={(e) => setCompetitionOther(e.target.value)}
                placeholder="e.g. Charity match"
              />
            </div>
          )}

          <div>
            <Label>Notes</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anything you want to add about this booking"
              rows={3}
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={isLoading}>Cancel</Button>
          <Button onClick={handleSave} disabled={isLoading} className="bg-emerald-600 hover:bg-emerald-700">
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}