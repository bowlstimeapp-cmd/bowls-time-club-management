import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, XCircle, Minus, Loader2 } from 'lucide-react';
import FoodChoiceSelect, { FoodChoiceBadge } from '@/components/selection/FoodChoiceSelect';

export default function AdminAvailabilityModal({
  open,
  onClose,
  selection,
  club,
  members,
  availabilities,
  onSave,
  isSaving,
}) {
  // Local state: map of email -> true | false | undefined
  const [localAvailability, setLocalAvailability] = useState({});
  // Local state: map of email -> chosen supper food ('' = none)
  const [localFood, setLocalFood] = useState({});

  const playerEmails = Object.values(selection?.selections || {}).filter(Boolean);
  const reserveRows = selection?.pick_reserves && selection?.reserves_mode === 'named'
    ? (selection.reserves || []).filter(r => r && r.email).sort((a, b) => (a.slot || 0) - (b.slot || 0))
    : [];
  const selectedEmails = [
    ...playerEmails,
    ...reserveRows.map(r => r.email).filter(e => !playerEmails.includes(e)),
  ];

  useEffect(() => {
    if (!open || !selection) return;
    // Initialise availability for selected players
    const init = {};
    playerEmails.forEach(email => {
      const avail = availabilities.find(a => a.user_email === email);
      init[email] = avail ? avail.is_available : undefined;
    });
    // Initialise food for every player and named reserve on the sheet
    const food = {};
    selectedEmails.forEach(email => {
      const avail = availabilities.find(a => a.user_email === email);
      food[email] = avail?.food_choice || '';
    });
    setLocalAvailability(init);
    setLocalFood(food);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selection, availabilities]);

  const reserveLabelFor = (email) => {
    const r = reserveRows.find(x => x.email === email);
    if (!r) return null;
    return r.type === 'away' ? 'Reserve (Away)' : 'Reserve (Home)';
  };

  const getMemberName = (email) => {
    const member = members.find(m => m.user_email === email);
    if (member?.first_name && member?.surname) return `${member.first_name} ${member.surname}`;
    return member?.user_name || email;
  };

  const toggle = (email, value) => {
    setLocalAvailability(prev => ({
      ...prev,
      // If clicking the same value, clear it back to undefined; otherwise set it
      [email]: prev[email] === value ? undefined : value,
    }));
    // An unavailable member has no supper choice
    if (value === false) {
      setLocalFood(prev => ({ ...prev, [email]: '' }));
    }
  };

  const handleSave = () => {
    // Only send food rows the admin actually changed
    const foodMap = {};
    Object.keys(localFood).forEach(email => {
      const saved = availabilities.find(a => a.user_email === email)?.food_choice || '';
      if ((localFood[email] || '') !== saved) foodMap[email] = localFood[email] || null;
    });
    onSave(localAvailability, foodMap);
  };

  const statusIcon = (status) => {
    if (status === true) return <CheckCircle className="w-4 h-4 text-emerald-600" />;
    if (status === false) return <XCircle className="w-4 h-4 text-red-600" />;
    return <Minus className="w-4 h-4 text-gray-400" />;
  };

  const statusLabel = (status) => {
    if (status === true) return <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">Available</Badge>;
    if (status === false) return <Badge className="bg-red-100 text-red-700 border-red-200">Unavailable</Badge>;
    return <Badge variant="outline" className="text-gray-400">Not set</Badge>;
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto mx-4 sm:mx-auto">
        <DialogHeader>
          <DialogTitle>Set Player Availability</DialogTitle>
        </DialogHeader>

        {selectedEmails.length === 0 ? (
          <p className="text-sm text-gray-500 py-4 text-center">No players selected for this match.</p>
        ) : (
          <div className="space-y-2 py-2">
            {selectedEmails.map(email => {
              const status = localAvailability[email];
              return (
                <div key={email} className="p-3 rounded-lg border bg-gray-50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {statusIcon(status)}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900">{getMemberName(email)}</p>
                        {reserveLabelFor(email) && (
                          <p className="text-xs font-semibold text-blue-700">{reserveLabelFor(email)}</p>
                        )}
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                          {statusLabel(status)}
                          <FoodChoiceBadge choice={localFood[email]} />
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <Button
                        size="sm"
                        variant={status === true ? 'default' : 'outline'}
                        className={status === true ? 'bg-emerald-600 hover:bg-emerald-700 h-8 text-xs' : 'h-8 text-xs'}
                        onClick={() => toggle(email, true)}
                      >
                        ✓
                      </Button>
                      <Button
                        size="sm"
                        variant={status === false ? 'default' : 'outline'}
                        className={status === false ? 'bg-red-600 hover:bg-red-700 h-8 text-xs' : 'h-8 text-xs text-red-600'}
                        onClick={() => toggle(email, false)}
                      >
                        ✗
                      </Button>
                    </div>
                  </div>
                  {status === true && (
                    <FoodChoiceSelect
                      club={club}
                      selection={selection}
                      value={localFood[email]}
                      onChange={(choice) => setLocalFood(prev => ({ ...prev, [email]: choice || '' }))}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button
            onClick={handleSave}
            disabled={isSaving || selectedEmails.length === 0}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            {isSaving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}