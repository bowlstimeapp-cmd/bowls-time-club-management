import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pencil, Plus } from 'lucide-react';
import useClubSquads from '@/hooks/useClubSquads';

const displayName = (m) =>
  m.first_name && m.surname ? `${m.first_name} ${m.surname}` : (m.user_name || m.user_email || '');

/** Add, edit and delete squads for a club (selectors and admins). */
export default function ClubSquadsDialog({ open, onOpenChange, clubId, members = [] }) {
  const { squads, saveSquad, deleteSquad } = useClubSquads(clubId);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const close = () => {
    setEditing(null);
    setSearch('');
    onOpenChange(false);
  };

  const startNew = () => {
    setEditing({ id: null, name: '', memberIds: [] });
    setSearch('');
  };

  const startEdit = (squad) => {
    setEditing({ id: squad.id, name: squad.name, memberIds: squad.member_ids || [] });
    setSearch('');
  };

  const toggleMember = (memberId) => {
    setEditing((prev) => {
      if (!prev) return prev;
      const has = prev.memberIds.includes(memberId);
      return {
        ...prev,
        memberIds: has ? prev.memberIds.filter((id) => id !== memberId) : [...prev.memberIds, memberId],
      };
    });
  };

  const save = async () => {
    if (!editing || !editing.name.trim()) return;
    setSaving(true);
    try {
      const ok = await saveSquad({ id: editing.id, name: editing.name.trim(), memberIds: editing.memberIds });
      if (ok) {
        setEditing(null);
        setSearch('');
      }
    } finally {
      setSaving(false);
    }
  };

  const remove = async (squad) => {
    if (!window.confirm(`Delete the squad "${squad.name}"? Selections keep their team but lose the squad link.`)) return;
    await deleteSquad(squad.id);
  };

  const searchTerm = search.trim().toLowerCase();
  const visibleMembers = searchTerm
    ? members.filter((m) => displayName(m).toLowerCase().includes(searchTerm))
    : members;

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Squads</DialogTitle>
        </DialogHeader>

        {editing ? (
          <div className="space-y-4">
            <div>
              <Label>Squad name</Label>
              <Input
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g. Saturday Fours"
                className="mt-1"
              />
            </div>

            <div>
              <Label>Members ({editing.memberIds.length})</Label>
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
                  const checked = editing.memberIds.includes(member.id);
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
              <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button
                onClick={save}
                disabled={saving || !editing.name.trim()}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                Save squad
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {squads.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-400">No squads yet.</p>
            ) : squads.map((squad) => (
              <div key={squad.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-900">{squad.name}</p>
                  <p className="text-xs text-gray-500">{(squad.member_ids || []).length} members</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="outline" size="sm" onClick={() => startEdit(squad)}>
                    <Pencil className="mr-1 h-4 w-4" />
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" className="text-red-600" onClick={() => remove(squad)}>
                    Delete
                  </Button>
                </div>
              </div>
            ))}

            <Button onClick={startNew} className="w-full bg-emerald-600 hover:bg-emerald-700">
              Add squad
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}