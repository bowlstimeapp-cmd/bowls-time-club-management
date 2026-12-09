import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams, Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { format, subMonths } from 'date-fns';
import { ArrowLeft, ArrowUpDown, Loader2, ShieldAlert } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { createPageUrl } from '@/utils';
import { filterOutSocialMembers, normaliseMembershipTypes } from '@/lib/membershipUtils';
import useClubSquads from '@/hooks/useClubSquads';

const displayName = (m) =>
  m.first_name && m.surname ? `${m.first_name} ${m.surname}` : (m.user_name || m.user_email || '');
const norm = (v) => String(v || '').trim().toLowerCase();

const COLUMNS = [
  { key: 'player', label: 'Player' },
  { key: 'selected', label: 'Selected' },
  { key: 'reserve', label: 'Reserve' },
  { key: 'last', label: 'Last selected' },
];

/** Who has played: selections and reserve calls per member over a date range. */
export default function SelectionReport() {
  const [searchParams] = useSearchParams();
  const clubId = searchParams.get('clubId');

  const [from, setFrom] = useState(format(subMonths(new Date(), 12), 'yyyy-MM-dd'));
  const [to, setTo] = useState('');
  const [matchType, setMatchType] = useState('all');
  const [squadFilter, setSquadFilter] = useState('all');
  const [sort, setSort] = useState({ key: 'player', dir: 'asc' });

  const { data: user } = useQuery({
    queryKey: ['me'],
    queryFn: () => base44.auth.me(),
  });

  const { data: membership, isLoading: membershipLoading } = useQuery({
    queryKey: ['myMembership', clubId, user?.email],
    queryFn: async () => {
      const memberships = await base44.entities.ClubMembership.filter({ club_id: clubId, user_email: user.email });
      return memberships[0];
    },
    enabled: !!clubId && !!user?.email,
  });

  const { data: club } = useQuery({
    queryKey: ['club', clubId],
    queryFn: async () => {
      const clubs = await base44.entities.Club.filter({ id: clubId });
      return clubs[0];
    },
    enabled: !!clubId,
  });

  const { data: members = [] } = useQuery({
    queryKey: ['clubMembers', clubId],
    queryFn: () => base44.entities.ClubMembership.filter({ club_id: clubId, status: 'approved' }),
    enabled: !!clubId,
  });

  const { data: selections = [], isLoading } = useQuery({
    queryKey: ['selectionReport', clubId],
    queryFn: () => base44.entities.TeamSelection.filter({ club_id: clubId, status: 'published' }, '-match_date', 5000),
    enabled: !!clubId,
  });

  const isSA = !!user && (user.role === 'admin' || membership?.role === 'admin' || membership?.role === 'selector');

  const { squads } = useClubSquads(clubId, isSA);

  const matchTypes = useMemo(
    () => [...new Set(selections.map((s) => s.competition).filter(Boolean))],
    [selections]
  );

  const squadEmails = useMemo(() => {
    if (squadFilter === 'all') return null;
    const squad = squads.find((s) => s.id === squadFilter);
    if (!squad) return new Set();
    const ids = new Set(squad.member_ids || []);
    return new Set(members.filter((m) => ids.has(m.id)).map((m) => m.user_email));
  }, [squadFilter, squads, members]);

  const rows = useMemo(() => {
    const nonSocial = filterOutSocialMembers(members, normaliseMembershipTypes(club?.membership_types || []));
    const list = nonSocial
      .filter((m) => !squadEmails || squadEmails.has(m.user_email))
      .map((m) => ({
        key: `${m.user_email}|${displayName(m)}`,
        email: m.user_email,
        name: displayName(m),
        selected: 0,
        reserve: 0,
        last: null,
      }));

    const byEmail = new Map();
    list.forEach((row) => {
      if (!byEmail.has(row.email)) byEmail.set(row.email, []);
      byEmail.get(row.email).push(row);
    });

    const pickRow = (email, recordedName) => {
      const candidates = byEmail.get(email);
      if (!candidates || candidates.length === 0) return null;
      if (recordedName) {
        const named = candidates.find((r) => norm(r.name) === norm(recordedName));
        if (named) return named;
      }
      return candidates[0];
    };

    const inRange = selections.filter((sel) => {
      if (from && sel.match_date < from) return false;
      if (to && sel.match_date > to) return false;
      if (matchType !== 'all' && sel.competition !== matchType) return false;
      if (squadFilter !== 'all' && sel.squad_id !== squadFilter) return false;
      return true;
    });

    const seen = new Set();
    inRange.forEach((sel) => {
      const names = sel.selection_names || {};
      Object.entries(sel.selections || {}).forEach(([position, email]) => {
        if (!email) return;
        const row = pickRow(email, names[position]);
        if (!row) return;
        const marker = `S|${sel.id}|${row.key}`;
        if (seen.has(marker)) return;
        seen.add(marker);
        row.selected += 1;
        if (!row.last || sel.match_date > row.last) row.last = sel.match_date;
      });
      (sel.reserves || []).forEach((reserve) => {
        if (!reserve?.email) return;
        const row = pickRow(reserve.email, null);
        if (!row) return;
        const marker = `R|${sel.id}|${row.key}`;
        if (seen.has(marker)) return;
        seen.add(marker);
        row.reserve += 1;
      });
    });

    return list;
  }, [members, club, selections, from, to, matchType, squadFilter, squadEmails]);

  const sorted = useMemo(() => {
    const list = [...rows];
    const dir = sort.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      if (sort.key === 'player') return a.name.localeCompare(b.name) * dir;
      if (sort.key === 'last') return ((a.last || '').localeCompare(b.last || '')) * dir;
      return ((a[sort.key] || 0) - (b[sort.key] || 0)) * dir;
    });
    return list;
  }, [rows, sort]);

  const toggleSort = (key) => {
    setSort((prev) => ({ key, dir: prev.key === key && prev.dir === 'asc' ? 'desc' : 'asc' }));
  };

  if (!clubId) return null;

  if (user && !membershipLoading && !isSA) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center p-8 max-w-md">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-red-100 flex items-center justify-center">
            <ShieldAlert className="w-8 h-8 text-red-500" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
          <p className="text-gray-600 mb-6">You need selector or club admin access to view this report.</p>
          <Link to={createPageUrl('Selection') + `?clubId=${clubId}`}>
            <button className="rounded-lg bg-emerald-600 px-4 py-2 text-white">Back to Selections</button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Link
            to={createPageUrl('Selection') + `?clubId=${clubId}`}
            className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Selection Report</h1>
            <p className="text-sm text-gray-500">{club?.name} · published selections, including archived</p>
          </div>
        </div>

        <Card className="mb-4">
          <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-4">
            <div>
              <Label>From</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>To (optional)</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Match type</Label>
              <Select value={matchType} onValueChange={setMatchType}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All match types</SelectItem>
                  {matchTypes.map((type) => (
                    <SelectItem key={type} value={type}>{type}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Squad</Label>
              <Select value={squadFilter} onValueChange={setSquadFilter}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All members</SelectItem>
                  {squads.map((squad) => (
                    <SelectItem key={squad.id} value={squad.id}>{squad.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
              </div>
            ) : sorted.length === 0 ? (
              <p className="py-12 text-center text-sm text-gray-400">No members match these filters.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px]">
                  <thead className="border-b bg-gray-50">
                    <tr>
                      {COLUMNS.map((column) => (
                        <th key={column.key} className="px-4 py-3 text-left">
                          <button
                            type="button"
                            onClick={() => toggleSort(column.key)}
                            className="inline-flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-gray-900"
                          >
                            {column.label}
                            <ArrowUpDown className="w-3.5 h-3.5" />
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {sorted.map((row) => (
                      <tr key={row.key} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <p className="text-sm font-medium text-gray-900">{row.name}</p>
                          <p className="text-xs text-gray-400">{row.email}</p>
                        </td>
                        <td className="px-4 py-3 text-sm font-semibold text-gray-800">{row.selected}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{row.reserve}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">
                          {row.last ? format(new Date(row.last), 'd MMM yyyy') : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}