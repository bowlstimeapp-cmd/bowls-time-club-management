import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar, Trophy, Pencil, Eye, CheckCircle, XCircle, ChevronDown, ChevronUp, ClipboardList, Trash2, UserCog } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { cn } from '@/lib/utils';
import { useLayoutTheme } from '@/lib/layoutTheme.jsx';
import ScorecardButton from '@/components/selection/ScorecardButton';
import FoodChoiceSelect from '@/components/selection/FoodChoiceSelect';

const competitionColors = {
  'Bramley': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'Wessex League': 'bg-blue-100 text-blue-800 border-blue-200',
  'Denny': 'bg-purple-100 text-purple-800 border-purple-200',
  'Top Club': 'bg-amber-100 text-amber-800 border-amber-200',
};

export default function SelectionCard({ 
  selection, 
  isSelector, 
  clubId, 
  myAvailability,
  onSetAvailability,
  isSettingAvailability,
  availabilities = [],
  members = [],
  onDelete,
  viewBtnRef,
  onViewClick,
  liveScoreBtnRef,
  onLiveScoreClick,
  onAdminSetAvailability,
  competitionColours = {},
  isReserve = false,
  club,
  userEmail,
  onFoodSaved,
}) {
  const [showAvailability, setShowAvailability] = useState(false);
  const { layout } = useLayoutTheme();

  const headerColour = competitionColours[selection.competition] || '#10b981';

  const countSelected = () => Object.values(selection.selections || {}).filter(Boolean).length;

  // Reserves shown as a small label — never counted as players
  const reservesLabel = selection.pick_reserves === true
    ? ((selection.reserves_mode || 'squad') === 'squad'
      ? 'Reserves from squad'
      : (() => {
          const n = (selection.reserves || []).filter(r => r && r.email).length;
          return n > 0 ? `+${n} reserve${n > 1 ? 's' : ''}` : null;
        })())
    : null;
  const ReserveBadge = ({ className = '' }) => isReserve ? (
    <Badge className={`bg-amber-100 text-amber-800 border-amber-200 ${className}`}>Reserve</Badge>
  ) : null;

  const getMemberName = (email) => {
    const member = members.find(m => m.user_email === email);
    return member?.user_name || email;
  };

  const getAvailabilityStatus = (email) => {
    const availability = availabilities.find(a => a.user_email === email);
    return availability?.is_available;
  };

  const myRecord = userEmail ? availabilities.find(a => a.user_email === userEmail) : undefined;
  const isMyMatch = !!userEmail && (
    Object.values(selection.selections || {}).includes(userEmail) ||
    (selection.pick_reserves === true && (selection.reserves_mode || 'squad') === 'named' &&
      (selection.reserves || []).some(r => r && r.email === userEmail))
  );

  const availableCount = availabilities.filter(a => a.is_available === true).length;
  const unavailableCount = availabilities.filter(a => a.is_available === false).length;

  const viewUrl = createPageUrl('SelectionView') + `?clubId=${clubId}&selectionId=${selection.id}`;
  const editUrl = createPageUrl('SelectionEditor') + `?clubId=${clubId}&selectionId=${selection.id}`;
  const liveUrl = createPageUrl('LiveScoring') + `?clubId=${clubId}&selectionId=${selection.id}`;

  const ActionButtons = ({ size = 'sm' }) => (
    <>
      {onViewClick ? (
        <Button ref={viewBtnRef} variant="outline" size={size} onClick={onViewClick}>
          <Eye className="w-4 h-4 mr-1" />View
        </Button>
      ) : (
        <Link to={viewUrl}>
          <Button ref={viewBtnRef} variant="outline" size={size}>
            <Eye className="w-4 h-4 mr-1" />View
          </Button>
        </Link>
      )}
      {selection.status === 'published' && (
        onLiveScoreClick ? (
          <Button ref={liveScoreBtnRef} variant="outline" size={size} onClick={onLiveScoreClick}>
            <ClipboardList className="w-4 h-4 mr-1" />Live Scoring
          </Button>
        ) : (
          <Link to={liveUrl}>
            <Button ref={liveScoreBtnRef} variant="outline" size={size}>
              <ClipboardList className="w-4 h-4 mr-1" />Live Scoring
            </Button>
          </Link>
        )
      )}
      {selection.status === 'published' && selection.id !== 'tour-selection' && (
        <ScorecardButton selection={selection} clubId={clubId} size={size} />
      )}
      {isSelector && (
        <>
          {onAdminSetAvailability && selection.status === 'published' && (
            <Button variant="outline" size={size} onClick={onAdminSetAvailability}>
              <UserCog className="w-4 h-4 mr-1" />Set Availability
            </Button>
          )}
          <Link to={editUrl}>
            <Button variant="outline" size={size}><Pencil className="w-4 h-4 mr-1" />Edit</Button>
          </Link>
          <Button variant="outline" size={size} onClick={() => onDelete?.(selection.id)} className="text-red-600 hover:text-red-700 hover:bg-red-50">
            <Trash2 className="w-4 h-4 mr-1" />Delete
          </Button>
        </>
      )}
    </>
  );

  const AvailabilitySection = () => {
    if (!selection.status === 'published' || !onSetAvailability) return null;
    return (
      <div className="border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="text-sm font-medium text-gray-700">Your Availability:</span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button size="sm" variant={myAvailability === true ? "default" : "outline"}
              className={cn(myAvailability === true && "bg-emerald-600 hover:bg-emerald-700")}
              onClick={() => onSetAvailability(true)} disabled={isSettingAvailability}>
              <CheckCircle className="w-4 h-4 mr-1" />Available
            </Button>
            <Button size="sm" variant={myAvailability === false ? "default" : "outline"}
              className={cn(myAvailability === false && "bg-red-600 hover:bg-red-700")}
              onClick={() => onSetAvailability(false)} disabled={isSettingAvailability}>
              <XCircle className="w-4 h-4 mr-1" />Unavailable
            </Button>
            {isMyMatch && (
              <FoodChoiceSelect
                club={club}
                selection={selection}
                email={userEmail}
                availability={myRecord}
                onSaved={onFoodSaved}
              />
            )}
          </div>
        </div>
        {isSelector && (
          <>
            <Button variant="ghost" size="sm" onClick={() => setShowAvailability(!showAvailability)} className="w-full justify-between text-gray-600">
              <span className="flex items-center gap-2">
                <span className="flex items-center gap-1 text-emerald-600"><CheckCircle className="w-4 h-4" /> {availableCount}</span>
                <span className="flex items-center gap-1 text-red-600"><XCircle className="w-4 h-4" /> {unavailableCount}</span>
              </span>
              {showAvailability ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </Button>
            {showAvailability && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {members.map(member => {
                  const status = getAvailabilityStatus(member.user_email);
                  return (
                    <div key={member.id} className="flex items-center gap-2 text-sm p-2 rounded-lg bg-gray-50">
                      {status === true ? <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        : status === false ? <XCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                        : <div className="w-4 h-4 rounded-full border-2 border-gray-300 flex-shrink-0" />}
                      <span className="truncate">{member.user_name}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  // ── COMPACT layout ──────────────────────────────────────────────
  if (layout === 'compact') {
    return (
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3 px-3 py-2 border rounded-lg hover:bg-gray-50 transition-colors bg-white">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-gray-900 truncate">
                {format(parseISO(selection.match_date), 'd MMM yyyy')}
              </span>
              {selection.match_name && <span className="text-sm text-gray-500 truncate">{selection.match_name}</span>}
              {selection.opponent && <span className="text-sm text-gray-500 truncate">vs {selection.opponent}</span>}
              <Badge className={`border text-xs ${competitionColors[selection.competition]}`}>
                {selection.competition}
              </Badge>
              <Badge variant={selection.status === 'published' ? 'default' : 'secondary'} className="text-xs">
                {selection.status === 'published' ? 'Published' : 'Draft'}
              </Badge>
              <ReserveBadge className="text-xs" />
              {selection.status === 'draft' && selection.rinks_booked && (
                <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs">
                  <CheckCircle className="w-3 h-3 mr-1" /> Rinks Booked
                </Badge>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-0.5">{countSelected()} selected{reservesLabel ? ` · ${reservesLabel}` : ''}</p>
          </div>
          <div className="flex flex-wrap gap-1.5 shrink-0">
            <ActionButtons size="sm" />
          </div>
        </div>
        {selection.status === 'published' && onSetAvailability && (
          <div className="mt-1 px-3">
            <AvailabilitySection />
          </div>
        )}
      </motion.div>
    );
  }

  // ── MINIMAL layout ──────────────────────────────────────────────
  if (layout === 'minimal') {
    return (
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-start gap-4 py-3 border-b last:border-b-0">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-0.5">
              <span className="text-sm font-semibold text-gray-900">
                {format(parseISO(selection.match_date), 'd MMMM yyyy')}
              </span>
              {selection.match_name && <span className="text-sm text-gray-600">· {selection.match_name}</span>}
              {selection.opponent && <span className="text-sm text-gray-600">· vs {selection.opponent}</span>}
            </div>
            <div className="flex items-center gap-2 flex-wrap text-xs text-gray-500">
              <span className="flex items-center gap-1"><Trophy className="w-3 h-3" />{selection.competition}</span>
              <span>· {countSelected()} players</span>
              {reservesLabel && <span>· {reservesLabel}</span>}
              {selection.status === 'draft' && <span className="text-amber-600">· Draft</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 shrink-0 mt-0.5">
            <ActionButtons size="sm" />
          </div>
        </div>
        {selection.status === 'published' && onSetAvailability && <AvailabilitySection />}
      </motion.div>
    );
  }

  // ── BOLD layout ─────────────────────────────────────────────────
  if (layout === 'bold') {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
<div className="rounded-xl overflow-hidden border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
  {/* Header strip with competition/match type */}
  <div className="px-4 py-2 flex items-center gap-1.5" style={{ backgroundColor: headerColour }}>
    <Trophy className="w-3.5 h-3.5 text-white shrink-0" />
    <span className="text-white text-sm font-semibold">{selection.competition}</span>
  </div>

  <div className="bg-white p-4">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className="text-lg font-bold text-gray-900">
            {format(parseISO(selection.match_date), 'd MMMM yyyy')}
          </span>
        </div>
        {selection.match_name && (
          <p className="text-base text-gray-600 font-medium">{selection.match_name}</p>
        )}
        {selection.opponent && (
          <p className="text-base text-gray-600 font-medium">vs {selection.opponent}</p>
        )}
        <p className="text-sm text-gray-400 mt-1">{countSelected()} players selected{reservesLabel ? ` · ${reservesLabel}` : ''}</p>
      </div>
      <div className="flex flex-wrap gap-2 shrink-0">
        <ActionButtons />
      </div>
    </div>
    {selection.status === 'published' && onSetAvailability && <AvailabilitySection />}
  </div>
</div>
      </motion.div>
    );
  }

  // ── DEFAULT layout ──────────────────────────────────────────────
return (
  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
    <Card className="hover:shadow-md transition-shadow overflow-hidden">
      <div className="px-4 py-2 flex items-center gap-1.5" style={{ backgroundColor: headerColour }}>
        <Trophy className="w-3.5 h-3.5 text-white shrink-0" />
        <span className="text-white text-sm font-semibold">{selection.competition}</span>
      </div>
      <CardContent className="p-4">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant={selection.status === 'published' ? 'default' : 'secondary'}>
                  {selection.status === 'published' ? 'Published' : 'Draft'}
                </Badge>
                <ReserveBadge className="text-xs" />
                {selection.status === 'draft' && selection.rinks_booked && (
                  <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">
                    <CheckCircle className="w-3 h-3 mr-1" /> Rinks Booked
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-4 text-sm text-gray-600">
                <span className="flex items-center gap-1">
                  <Calendar className="w-4 h-4" />
                  {format(parseISO(selection.match_date), 'd MMMM yyyy')}
                </span>
                {selection.match_name && <span className="font-medium">{selection.match_name}</span>}
                {selection.opponent && <span className="font-medium">vs {selection.opponent}</span>}
                {selection.competition === 'Fantastic 5s' && selection.friendly_location && (
                  <Badge variant="outline" className={selection.friendly_location === 'Home' ? 'bg-blue-50 text-blue-700 border-blue-200 text-xs' : 'bg-orange-50 text-orange-700 border-orange-200 text-xs'}>
                    {selection.friendly_location === 'Home' ? 'HOME' : 'AWAY'}
                  </Badge>
                )}
              </div>
              <p className="text-sm text-gray-500">{countSelected()} players selected{reservesLabel ? ` · ${reservesLabel}` : ''}</p>
            </div>
            <div className="flex gap-2 flex-wrap shrink-0">
              <ActionButtons />
            </div>
          </div>
          {selection.status === 'published' && onSetAvailability && <AvailabilitySection />}
        </div>
      </CardContent>
    </Card>
  </motion.div>
  );
}