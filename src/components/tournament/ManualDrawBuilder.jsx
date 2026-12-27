import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ListOrdered, Shuffle } from 'lucide-react';

const EMPTY = '__empty__';

export default function ManualDrawBuilder({ entries, getEntryName, onBuild }) {
  const bracketSize = Math.max(2, Math.pow(2, Math.ceil(Math.log2(Math.max(entries.length, 2)))));
  const entryKey = entries.join('|');
  const [slots, setSlots] = useState(() => Array(bracketSize).fill(null));

  useEffect(() => {
    setSlots(Array(bracketSize).fill(null));
  }, [bracketSize, entryKey]);

  const assigned = slots.filter(Boolean);
  const remaining = entries.filter((entry) => !assigned.includes(entry));
  const matchCount = bracketSize / 2;

  const assign = (slotIndex, value) => {
    setSlots((prev) => {
      const next = [...prev];
      if (value === EMPTY) {
        next[slotIndex] = null;
        return next;
      }
      next.forEach((entry, i) => {
        if (entry === value) next[i] = null;
      });
      next[slotIndex] = value;
      return next;
    });
  };

  const fillInOrder = () => {
    setSlots((prev) => {
      const next = [...prev];
      let cursor = 0;
      entries.forEach((entry) => {
        if (next.includes(entry)) return;
        while (cursor < next.length && next[cursor]) cursor += 1;
        if (cursor < next.length) {
          next[cursor] = entry;
          cursor += 1;
        }
      });
      return next;
    });
  };

  if (entries.length < 2) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-gray-500">
          <ListOrdered className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p>Select at least 2 entries to build the draw</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListOrdered className="w-5 h-5 text-emerald-600" />
          Manual draw
        </CardTitle>
        <CardDescription>
          Place each entry into a first-round slot. Leave a slot empty to give that entry a bye.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {Array.from({ length: matchCount }, (_, matchIndex) => (
            <div key={matchIndex} className="border rounded-lg p-3 space-y-2">
              <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
                Match {matchIndex + 1}
              </div>
              {[matchIndex * 2, matchIndex * 2 + 1].map((slotIndex) => {
                const options = [slots[slotIndex], ...remaining].filter(Boolean);
                return (
                  <Select
                    key={slotIndex}
                    value={slots[slotIndex] || undefined}
                    onValueChange={(value) => assign(slotIndex, value)}
                  >
                    <SelectTrigger className="text-sm">
                      <SelectValue placeholder="Empty (bye)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={EMPTY}>Empty (bye)</SelectItem>
                      {options.map((entry) => (
                        <SelectItem key={entry} value={entry}>
                          {getEntryName(entry)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
          <span className="text-sm text-gray-500">
            {remaining.length > 0 ? `${remaining.length} not placed yet` : 'All entries placed'}
          </span>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={fillInOrder} disabled={remaining.length === 0}>
              <Shuffle className="w-4 h-4 mr-2" />
              Fill remaining
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => onBuild(slots)}
              disabled={remaining.length > 0}
            >
              Build Draw
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}