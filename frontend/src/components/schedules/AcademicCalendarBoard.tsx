import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  Columns3,
  Layers,
  MapPin,
  Plus,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/StateFeedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  buildTimetableMatrix,
  getDayLabel,
  getSubjectColor,
} from '@/lib/schedule-utils';
import {
  DAYS_OF_WEEK,
  REGIME_LABELS,
  type Period,
  type ScheduleConsultationView,
  type ScheduleEntry,
} from '@/types/api';

const LazyFullCalendarTimeGrid = lazy(
  () => import('./FullCalendarTimeGrid')
);

type BoardDisplayMode = 'weekly' | 'daily' | 'fullcalendar';

interface AcademicCalendarBoardProps {
  lessons: ScheduleEntry[];
  periods: Period[];
  regimeFilter?: string;
  viewContext?: ScheduleConsultationView;
  editable?: boolean;
  onSelectLesson?: (lesson: ScheduleEntry) => void;
  onEmptySlotClick?: (dayOfWeek: number, startTime: string, endTime: string) => void;
  onFullCalendarDrop?: (lesson: ScheduleEntry, targetDay: number, targetTime: string) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function AcademicCalendarBoard({
  lessons,
  periods,
  regimeFilter,
  viewContext = 'class',
  editable = false,
  onSelectLesson,
  onEmptySlotClick,
  onFullCalendarDrop,
  emptyTitle = 'Sem aulas alocadas para os filtros seleccionados',
  emptyDescription = 'Ajuste os filtros ou utilize o motor de geração automática para preencher a grelha.',
}: AcademicCalendarBoardProps) {
  const [displayMode, setDisplayMode] = useState<BoardDisplayMode>('weekly');
  const [selectedDay, setSelectedDay] = useState<number>(0);
  const [inspectedLesson, setInspectedLesson] = useState<ScheduleEntry | null>(null);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const matrix = useMemo(
    () => buildTimetableMatrix(lessons, periods, regimeFilter),
    [lessons, periods, regimeFilter]
  );

  const dailyLessons = useMemo(() => {
    return lessons
      .filter((l) => l.day_of_week === selectedDay)
      .sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''));
  }, [lessons, selectedDay]);

  const handleLessonClick = (lesson: ScheduleEntry) => {
    if (editable && onSelectLesson && !lesson.is_preview) {
      onSelectLesson(lesson);
      return;
    }
    setInspectedLesson(lesson);
  };

  if (lessons.length === 0 && matrix.timeRows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={displayMode}
          onValueChange={(val) => setDisplayMode(val as BoardDisplayMode)}
        >
          <TabsList>
            <TabsTrigger value="weekly" className="gap-1.5">
              <Columns3 className="h-3.5 w-3.5" />
              Grelha Semanal
            </TabsTrigger>
            <TabsTrigger value="daily" className="gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" />
              Vista Diária
            </TabsTrigger>
            <TabsTrigger value="fullcalendar" className="gap-1.5">
              <CalendarRange className="h-3.5 w-3.5" />
              Calendário
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>
            <strong className="text-foreground">{lessons.length}</strong> aula(s) apresentada(s)
          </span>
          {lessons.some((l) => l.is_preview) && (
            <Badge variant="outline" className="border-teal-600/40 bg-teal-500/10 text-teal-700 dark:text-teal-300">
              <Sparkles className="mr-1 h-3 w-3" />
              Inclui pré-visualização não gravada
            </Badge>
          )}
        </div>
      </div>

      {displayMode === 'weekly' && (
        <>
          {lessons.length === 0 && !editable ? (
            <EmptyState title={emptyTitle} description={emptyDescription} />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-card shadow-xs">
              <table className="w-full min-w-[780px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    <th className="w-32 px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Horário
                    </th>
                    {matrix.dayIndices.map((dayIdx) => (
                      <th
                        key={dayIdx}
                        className="border-l border-border px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-foreground"
                      >
                        {DAYS_OF_WEEK[dayIdx] ?? `Dia ${dayIdx}`}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrix.timeRows.map((row) => (
                    <tr key={row.key} className="border-b border-border last:border-b-0">
                      <td className="align-top bg-muted/20 px-3 py-3 font-mono text-xs font-medium text-muted-foreground whitespace-nowrap">
                        {row.label}
                      </td>
                      {matrix.dayIndices.map((dayIdx) => {
                        const cellLessons = matrix.cells[row.key]?.[dayIdx] ?? [];
                        return (
                          <td
                            key={`${row.key}-${dayIdx}`}
                            className="border-l border-border p-1.5 align-top min-w-[140px]"
                          >
                            <div className="space-y-1.5">
                              {cellLessons.map((lesson) => {
                                const color = getSubjectColor(
                                  lesson.subject_code ?? lesson.subject_name ?? lesson.assignment_id
                                );
                                return (
                                  <button
                                    key={lesson.id}
                                    type="button"
                                    onClick={() => handleLessonClick(lesson)}
                                    className={`w-full rounded-md border px-2.5 py-2 text-left transition hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/40 ${color.cardBorder} ${color.cardBg} ${
                                      lesson.is_preview ? 'ring-1 ring-dashed ring-teal-600/60' : ''
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-1">
                                      <span className="text-xs font-semibold leading-snug text-foreground line-clamp-2">
                                        {lesson.subject_name}
                                      </span>
                                      {lesson.is_preview ? (
                                        <span className="shrink-0 rounded bg-teal-600/15 px-1 py-0.5 text-[10px] font-medium text-teal-800 dark:text-teal-200">
                                          Simulação
                                        </span>
                                      ) : lesson.is_published === false ? (
                                        <span className="shrink-0 rounded bg-amber-500/15 px-1 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-200">
                                          Rascunho
                                        </span>
                                      ) : null}
                                    </div>
                                    <div className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
                                      {viewContext !== 'class' && (
                                        <div className="truncate font-medium text-foreground/85">
                                          Turma {lesson.class_code}
                                        </div>
                                      )}
                                      {viewContext !== 'teacher' && (
                                        <div className="truncate">{lesson.teacher_name}</div>
                                      )}
                                      {viewContext !== 'room' && (
                                        <div className="truncate">Sala {lesson.room_code}</div>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                              {editable && onEmptySlotClick && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onEmptySlotClick(dayIdx, row.start_time, row.end_time)
                                  }
                                  className="flex w-full items-center justify-center gap-1 rounded border border-dashed border-transparent py-1.5 text-[11px] text-muted-foreground/70 transition hover:border-border hover:bg-muted/40 hover:text-foreground"
                                  title="Adicionar aula neste bloco"
                                >
                                  <Plus className="h-3 w-3" />
                                  {cellLessons.length === 0 ? 'Adicionar' : 'Outro bloco'}
                                </button>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {displayMode === 'daily' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {DAYS_OF_WEEK.map((dayLabel, idx) => {
              const count = lessons.filter((l) => l.day_of_week === idx).length;
              const active = selectedDay === idx;
              return (
                <Button
                  key={dayLabel}
                  type="button"
                  size="sm"
                  variant={active ? 'default' : 'outline'}
                  onClick={() => setSelectedDay(idx)}
                  className="gap-1.5"
                >
                  <span>{dayLabel}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] ${
                      active
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {count}
                  </span>
                </Button>
              );
            })}
          </div>

          {dailyLessons.length === 0 ? (
            <EmptyState
              title={`Sem aulas em ${DAYS_OF_WEEK[selectedDay]}`}
              description="Seleccione outro dia da semana ou adicione aulas manualmente."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {dailyLessons.map((lesson) => {
                const color = getSubjectColor(
                  lesson.subject_code ?? lesson.subject_name ?? lesson.assignment_id
                );
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => handleLessonClick(lesson)}
                    className={`flex flex-col justify-between rounded-lg border p-4 text-left transition hover:shadow-sm ${color.cardBorder} ${color.cardBg}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-foreground">
                          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                          {lesson.start_time} – {lesson.end_time}
                        </span>
                        {lesson.is_preview ? (
                          <Badge variant="outline">Simulação</Badge>
                        ) : lesson.is_published ? (
                          <Badge variant="secondary">Publicado</Badge>
                        ) : (
                          <Badge variant="outline">Rascunho</Badge>
                        )}
                      </div>
                      <h4 className="mt-2 text-sm font-semibold text-foreground">
                        {lesson.subject_name}
                      </h4>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-1.5 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 truncate">
                        <Layers className="h-3.5 w-3.5 shrink-0" />
                        Turma {lesson.class_code}
                      </span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        Sala {lesson.room_code}
                      </span>
                      <span className="col-span-2 inline-flex items-center gap-1 truncate">
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        {lesson.teacher_name}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {displayMode === 'fullcalendar' && isClient && (
        <Suspense
          fallback={
            <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              A carregar calendário interactivo...
            </div>
          }
        >
          <LazyFullCalendarTimeGrid
            lessons={lessons}
            editable={editable}
            onSelectLesson={handleLessonClick}
            onDropLesson={onFullCalendarDrop}
          />
        </Suspense>
      )}

      <Dialog
        open={Boolean(inspectedLesson)}
        onOpenChange={(open) => !open && setInspectedLesson(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{inspectedLesson?.subject_name}</DialogTitle>
            <DialogDescription>
              {getDayLabel(inspectedLesson?.day_of_week)} · {inspectedLesson?.start_time} –{' '}
              {inspectedLesson?.end_time}
            </DialogDescription>
          </DialogHeader>
          {inspectedLesson && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-md border border-border bg-muted/30 p-3">
                <div>
                  <p className="text-xs text-muted-foreground">Turma</p>
                  <p className="font-medium text-foreground">{inspectedLesson.class_code}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Sala</p>
                  <p className="font-medium text-foreground">
                    {inspectedLesson.room_code}
                    {inspectedLesson.room_capacity
                      ? ` (${inspectedLesson.room_capacity} lug.)`
                      : ''}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground">Docente</p>
                  <p className="font-medium text-foreground">{inspectedLesson.teacher_name}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Regime</p>
                  <p className="font-medium text-foreground">
                    {inspectedLesson.regime ? REGIME_LABELS[inspectedLesson.regime] : '-'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Estado</p>
                  <p className="inline-flex items-center gap-1 font-medium text-foreground">
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                    {inspectedLesson.is_preview
                      ? 'Simulação'
                      : inspectedLesson.is_published
                        ? 'Publicado'
                        : 'Rascunho'}
                  </p>
                </div>
              </div>
              <div className="flex justify-end">
                <Button type="button" variant="outline" onClick={() => setInspectedLesson(null)}>
                  Fechar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
