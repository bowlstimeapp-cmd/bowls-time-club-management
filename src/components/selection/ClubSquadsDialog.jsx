import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Pencil } from 'lucide-react';
import useClubSquads from '@/hooks/useClubSquads';
import SquadEditorForm from '@/components/selection/SquadEditorForm';
import { useConfirm } from '@/lib/ConfirmContext';

/** Add, edit and delete squads for a club (selectors and admins). */
export default function ClubSquadsDialog({ open, onOpenChange, clubId, members = [] }) {
  const { squads, saveSquad, deleteSquad } = useClubSquads(clubId);
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const close = () => {
    setEditing(null);
    onOpenChange(false);
  };

  const startNew = () => setEditing({ id: null, name: '', memberIds: [] });
  const startEdit = (squad) => setEditing({ id: squad.id, name: squad.name, memberIds: squad.member_ids || [] });

  const save = async ({ name, memberIds }) => {
    if (!editing) return;
    setSaving(true);
    try {
      const ok = await saveSquad({ id: editing.id, name, memberIds });
      if (ok) setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (squad) => {
    const ok = await confirm({
      title: 'Delete this squad?',
      description: `"${squad.name}" is removed. Team sheets keep their players but lose the squad link.`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    await deleteSquad(squad.id);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Squads</DialogTitle>
        </DialogHeader>

        {editing ? (
          <SquadEditorForm
            key={editing.id || 'new'}
            members={members}
            initial={editing}
            onSave={save}
            onCancel={() => setEditing(null)}
            saving={saving}
          />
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