import React from 'react';
import { Button } from '@/components/ui/button';
import { Pencil, Trash2 } from 'lucide-react';

const displayName = (m) =>
  m.first_name && m.surname ? `${m.first_name} ${m.surname}` : (m.user_name || m.user_email || '');

/** One squad on the Squads page: name, member chips, edit and delete. */
export default function SquadCard({ squad, members = [], onEdit, onDelete }) {
  const squadMembers = (squad.member_ids || [])
    .map((id) => members.find((m) => m.id === id))
    .filter(Boolean);
  const shown = squadMembers.slice(0, 8);
  const remaining = squadMembers.length - shown.length;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{squad.name}</p>
          <p className="text-xs text-gray-500">
            {squadMembers.length} member{squadMembers.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button variant="outline" size="sm" onClick={() => onEdit(squad)}>
            <Pencil className="mr-1 h-4 w-4" />
            Edit
          </Button>
          <Button variant="ghost" size="sm" className="text-red-600" onClick={() => onDelete(squad)} aria-label={`Delete ${squad.name}`}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {squadMembers.length === 0 ? (
        <p className="mt-3 text-sm text-gray-400">No members yet</p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {shown.map((member) => (
            <span
              key={member.id}
              className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800"
            >
              {displayName(member)}
            </span>
          ))}
          {remaining > 0 && (
            <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600">
              +{remaining} more
            </span>
          )}
        </div>
      )}
    </div>
  );
}