import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { format, parseISO } from 'date-fns';

const positionLabel = (value) => {
  if (!value) return null;
  return value === 'skip' ? 'Skip' : value;
};

const byName = (a, b) =>
  (a.member_name || '').localeCompare(b.member_name || '', undefined, { sensitivity: 'base' });

/** Members who are available for one fixture, and those who said they are not. */
export default function FixtureSignUpDialog({ open, onOpenChange, fixture, competitionName, interests = [] }) {
  const available = interests.filter((i) => i.status !== 'unavailable').sort(byName);
  const unavailable = interests.filter((i) => i.status === 'unavailable').sort(byName);

  const subtitle = fixture
    ? [competitionName || 'Fixture', fixture.opponent, fixture.date ? format(parseISO(fixture.date), 'EEE d MMM yyyy') : null]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Who can play</DialogTitle>
          {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
        </DialogHeader>

        <div className="py-2 space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-emerald-700 mb-2">Available ({available.length})</h3>
            {available.length === 0 ? (
              <p className="text-sm text-gray-400">No one has said they are available yet.</p>
            ) : (
              <ul className="divide-y">
                {available.map((i, index) => (
                  <li key={i.id || `${i.user_email}-${index}`} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{i.member_name || i.user_email}</p>
                      <p className="text-xs text-gray-400 truncate">{i.user_email}</p>
                    </div>
                    {positionLabel(i.preferred_position) && (
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                        Pref: {positionLabel(i.preferred_position)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold text-red-700 mb-2">Unavailable ({unavailable.length})</h3>
            {unavailable.length === 0 ? (
              <p className="text-sm text-gray-400">No one has marked themselves unavailable.</p>
            ) : (
              <ul className="divide-y">
                {unavailable.map((i, index) => (
                  <li key={i.id || `${i.user_email}-${index}`} className="py-2.5 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{i.member_name || i.user_email}</p>
                    <p className="text-xs text-gray-400 truncate">{i.user_email}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}