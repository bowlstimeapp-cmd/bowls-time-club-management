import React from 'react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { GripVertical } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatTime12h, matchVersusLabel } from '@/lib/tournamentSchedule';

export default function TournamentSessionBoard({
  sessions,
  rinkCount,
  getMemberName,
  onMoveGame,
  onChangeRink,
}) {
  const handleDragEnd = (result) => {
    if (!result.destination) return;
    const targetSession = Number(result.destination.droppableId.replace('session-', ''));
    onMoveGame(result.draggableId, targetSession);
  };

  const rinkNumbers = Array.from({ length: rinkCount }, (_, i) => i + 1);

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <div className="space-y-3">
        {sessions.map((session) => (
          <Droppable droppableId={`session-${session.index}`} key={session.index}>
            {(provided, snapshot) => (
              <div
                ref={provided.innerRef}
                {...provided.droppableProps}
                className={cn(
                  'rounded-lg border p-2 transition-colors',
                  snapshot.isDraggingOver ? 'border-emerald-400 bg-emerald-50' : 'border-gray-200 bg-gray-50',
                )}
              >
                <div className="flex items-center justify-between px-1 pb-2">
                  <span className="text-xs font-semibold text-emerald-700">Session {session.index + 1}</span>
                  <span className="text-xs text-gray-500">{formatTime12h(session.time)}</span>
                </div>
                <div className="space-y-2">
                  {session.games.map((game, index) => (
                    <Draggable draggableId={game.match.id} index={index} key={game.match.id}>
                      {(dragProvided, dragSnapshot) => (
                        <div
                          ref={dragProvided.innerRef}
                          {...dragProvided.draggableProps}
                          className={cn(
                            'flex items-center gap-2 rounded-md border bg-white p-2',
                            dragSnapshot.isDragging && 'shadow-lg ring-1 ring-emerald-400',
                          )}
                        >
                          <span
                            {...dragProvided.dragHandleProps}
                            className="shrink-0 text-gray-400 touch-none"
                            aria-label="Move game"
                          >
                            <GripVertical className="w-4 h-4" />
                          </span>
                          <Select
                            value={String(game.rink)}
                            onValueChange={(value) => onChangeRink(game.match.id, Number(value))}
                          >
                            <SelectTrigger className="w-[84px] h-8 text-xs shrink-0">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {rinkNumbers.map((n) => (
                                <SelectItem key={n} value={String(n)}>Rink {n}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-medium text-gray-500">{game.roundName}</div>
                            <div className="text-sm text-gray-900">
                              {matchVersusLabel(game.match, game.roundIndex, game.matchIndex, getMemberName)}
                            </div>
                          </div>
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                  {session.games.length === 0 && !snapshot.isDraggingOver && (
                    <p className="px-1 pb-1 text-xs text-gray-400">Drop a game here to play it in this session</p>
                  )}
                </div>
              </div>
            )}
          </Droppable>
        ))}
      </div>
    </DragDropContext>
  );
}