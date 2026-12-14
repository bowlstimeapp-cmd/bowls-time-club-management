import React from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, Loader2, Mail, Trash2, UserX } from 'lucide-react';

export default function RemoveMemberDialog({ open, member, onClose, onConfirm, isLoading }) {
  if (!open || !member) return null;

  const name = member.user_name
    || [member.first_name, member.surname].filter(Boolean).join(' ')
    || member.user_email;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <Card className="max-w-md w-full rounded-2xl shadow-xl border-0">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg text-red-600 flex items-center gap-2">
            <UserX className="w-5 h-5" />
            Remove member
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-4">
            <p className="font-semibold text-slate-900">{name}</p>
            <p className="text-sm text-slate-500 flex items-center gap-1.5 mt-0.5 break-all">
              <Mail className="w-3.5 h-3.5 flex-shrink-0" />
              {member.user_email}
            </p>
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3">
            <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
            <p className="text-sm text-amber-800">
              Do you want to delete their account as well? Deleting removes everything stored about them in this club — membership, bookings, availability, competition entries and other records. This cannot be undone.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Button
              className="w-full rounded-xl h-11 bg-red-600 hover:bg-red-700"
              onClick={() => onConfirm(true)}
              disabled={isLoading}
            >
              {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
              Yes, delete account and all their data
            </Button>
            <Button
              variant="outline"
              className="w-full rounded-xl h-11 border-slate-200"
              onClick={() => onConfirm(false)}
              disabled={isLoading}
            >
              No, just remove them from the club
            </Button>
            <Button
              variant="ghost"
              className="w-full rounded-xl h-11 text-slate-500"
              onClick={onClose}
              disabled={isLoading}
            >
              Cancel
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}