import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Loader2, UtensilsCrossed } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const NONE = '__none__';

// Small badge showing a member's chosen supper food
export function FoodChoiceBadge({ choice, className }) {
  if (!choice) return null;
  return (
    <Badge className={cn('bg-amber-100 text-amber-800 border-amber-200 text-[11px] font-medium', className)}>
      {choice}
    </Badge>
  );
}

// The club's options, keeping a choice that has since been removed from settings
export function foodChoiceOptions(club, current) {
  const options = club?.supper_food_options || [];
  if (current && !options.includes(current)) return [...options, current];
  return options;
}

/**
 * Supper food choice for Friendly matches.
 *
 * Uncontrolled (default): saves the choice straight onto the member's
 * MemberAvailability record, creating it if none exists.
 * Controlled (pass `onChange`): renders the drop-down only, for the admin
 * availability modal where choices are saved with the modal's Save button.
 */
export default function FoodChoiceSelect({
  club,
  selection,
  email,
  availability,
  onSaved,
  value,
  onChange,
  className,
}) {
  const [saving, setSaving] = useState(false);
  const controlled = typeof onChange === 'function';

  if (!club?.supper_food_enabled) return null;
  if (selection?.competition !== 'Friendly') return null;

  const stored = controlled ? (value || '') : (availability?.food_choice || '');
  const options = foodChoiceOptions(club, stored);
  if (options.length === 0) return null;

  if (!controlled) {
    if (!email) return null;
    if (availability?.is_available === false) return null;
  }

  const handleChange = async (next) => {
    const choice = next === NONE ? null : next;
    if (controlled) {
      onChange(choice);
      return;
    }
    setSaving(true);
    try {
      if (availability) {
        await base44.entities.MemberAvailability.update(availability.id, { food_choice: choice });
      } else {
        await base44.entities.MemberAvailability.create({
          club_id: selection?.club_id || club?.id,
          selection_id: selection?.id,
          user_email: email,
          food_choice: choice,
        });
      }
      toast.success(choice ? 'Supper choice saved' : 'Supper choice cleared');
      onSaved?.();
    } catch (err) {
      toast.error(err?.message || 'Could not save your supper choice');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <UtensilsCrossed className="w-4 h-4 text-gray-500 shrink-0" />
      <Select value={stored || NONE} onValueChange={handleChange} disabled={saving}>
        <SelectTrigger className="h-11 text-base bg-white w-full sm:w-[190px]" aria-label="Supper food choice">
          <SelectValue placeholder="Supper food" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE} className="text-base">None</SelectItem>
          {options.map(option => (
            <SelectItem key={option} value={option} className="text-base">{option}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {saving && <Loader2 className="w-4 h-4 animate-spin text-gray-400 shrink-0" />}
    </div>
  );
}