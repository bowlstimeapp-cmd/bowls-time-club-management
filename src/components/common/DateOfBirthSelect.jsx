import React, { useState, useEffect, useRef } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const MONTHS = [
  ['01', 'Jan'], ['02', 'Feb'], ['03', 'Mar'], ['04', 'Apr'],
  ['05', 'May'], ['06', 'Jun'], ['07', 'Jul'], ['08', 'Aug'],
  ['09', 'Sep'], ['10', 'Oct'], ['11', 'Nov'], ['12', 'Dec'],
];

const parse = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  return match
    ? { year: match[1], month: match[2], day: match[3] }
    : { year: '', month: '', day: '' };
};

const daysInMonth = (year, month) => {
  if (!year || !month) return 31;
  return new Date(Number(year), Number(month), 0).getDate();
};

export default function DateOfBirthSelect({ value, onChange, disabled = false }) {
  const [parts, setParts] = useState(() => parse(value));
  const lastEmitted = useRef(value || '');

  // Re-sync only when the value changes from outside (e.g. a member record loads)
  useEffect(() => {
    if ((value || '') === lastEmitted.current) return;
    lastEmitted.current = value || '';
    setParts(parse(value));
  }, [value]);

  const currentYear = new Date().getFullYear();
  const years = [];
  for (let year = currentYear; year >= currentYear - 110; year--) years.push(String(year));

  const dayCount = daysInMonth(parts.year, parts.month);
  const days = Array.from({ length: dayCount }, (_, i) => String(i + 1).padStart(2, '0'));

  const update = (key, nextValue) => {
    const next = { ...parts, [key]: nextValue };
    const limit = daysInMonth(next.year, next.month);
    if (next.day && Number(next.day) > limit) next.day = String(limit).padStart(2, '0');
    setParts(next);
    if (next.year && next.month && next.day) {
      const iso = `${next.year}-${next.month}-${next.day}`;
      lastEmitted.current = iso;
      onChange(iso);
    }
  };

  return (
    <div className="grid grid-cols-3 gap-2">
      <Select value={parts.day || undefined} onValueChange={(v) => update('day', v)} disabled={disabled}>
        <SelectTrigger aria-label="Day">
          <SelectValue placeholder="Day" />
        </SelectTrigger>
        <SelectContent>
          {days.map((day) => (
            <SelectItem key={day} value={day}>{Number(day)}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={parts.month || undefined} onValueChange={(v) => update('month', v)} disabled={disabled}>
        <SelectTrigger aria-label="Month">
          <SelectValue placeholder="Month" />
        </SelectTrigger>
        <SelectContent>
          {MONTHS.map(([value, label]) => (
            <SelectItem key={value} value={value}>{label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={parts.year || undefined} onValueChange={(v) => update('year', v)} disabled={disabled}>
        <SelectTrigger aria-label="Year">
          <SelectValue placeholder="Year" />
        </SelectTrigger>
        <SelectContent className="max-h-64">
          {years.map((year) => (
            <SelectItem key={year} value={year}>{year}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}