import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const displayName = (m) =>
  m.first_name && m.surname ? `${m.first_name} ${m.surname}` : (m.user_name || m.user_email || '');

/** Squad name + member picker, shared by the Selection dialog and the Squads page. */
export default function SquadEditorForm({ members = [], initial, onSave, onCancel, saving = false }) {
  const [name, setName] = useState(initial?.name || '');
  const [memberIds, setMemberIds] = useState(initial?.memberIds || []);
  const [search, setSearch] = useState('');

  const toggleMember = (memberId) => {
    setMemberIds((prev) => (
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    ));
  };

  const searchTerm = search.trim().toLowerCase();
  const visibleMembers = searchTerm
    ? members.filter((m) =>
        displayName(m).toLowerCase().includes(searchTerm) ||
        String(m.user_email || '').toLowerCase().includes(searchTerm))
    : members;

  return (
    <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
      <div>
        <Label>Squad name</Label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Saturday Fours"
          className="mt-1"
        />
      </div>

      <div>
        <Label>Members ({memberIds.length})</Label>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search members..."
          className="mt-1"
        />
        <div className="mt-2 max-h-72 divide-y overflow-y-auto rounded-lg border">
          {visibleMembers.length === 0 ? (
            <p className="px-3 py-3 text-sm text-gray-400">No members found</p>
          ) : visibleMembers.map((member) => {
            const checked = memberIds.includes(member.id);
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => toggleMember(member.id)}
                className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors ${
                  checked ? 'bg-emerald-50 text-emerald-800' : 'hover:bg-gray-50'
                }`}
              >
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                  checked ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-gray-300'
                }`}>
                  {checked ? '✓' : ''}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{displayName(member)}</span>
                  <span className="block truncate text-xs text-gray-400">{member.user_email}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button
          onClick={() => onSave({ name: name.trim(), memberIds })}
          disabled={saving || !name.trim()}
          className="bg-emerald-600 hover:bg-emerald-700"
        >
          Save squad
        </Button>
      </div>
    </div>
  );
}