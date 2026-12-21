import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Gauge,
  Loader2,
  Pencil,
  Play,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { AcademicCalendarBoard } from '@/components/schedules/AcademicCalendarBoard';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { ErrorState, LoadingState } from '@/components/shared/StateFeedback';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { ApiClientError } from '@/lib/http';
import {
  getDayLabel,
  previewItemsToScheduleEntries,
} from '@/lib/schedule-utils';
import {
  scheduleLessonSchema,
  scheduleUpdateLessonSchema,
  type ScheduleLessonFormValues,
  type ScheduleUpdateLessonFormValues,
} from '@/lib/validation';
import { schedulesService } from '@/services/schedules.service';
import {
  DAYS_OF_WEEK,
  REGIME_LABELS,
  type Assignment,
  type Period,
  type Regime,
  type Room,
  type ScheduleEntry,
  type ScheduleGenerationRun,
  type ScheduleOptionsData,
  type ScheduleValidationResult,
} from '@/types/api';

const FILTER_ALL = '__all__';

const RUN_STATUS_META: Record<
  ScheduleGenerationRun['status'],
  { label: string; badgeVariant: 'default' | 'secondary' | 'destructive' | 'outline' }
> = {
  queued: { label: 'Em fila', badgeVariant: 'secondary' },
  processing: { label: 'A processar', badgeVariant: 'secondary' },
  completed: { label: 'Concluída', badgeVariant: 'default' },
  partial: { label: 'Parcial', badgeVariant: 'outline' },
  failed: { label: 'Falhou', badgeVariant: 'destructive' },
};

function ManualCreateLessonDialog({
  open,
  onOpenChange,
  semesterId,
  assignments,
  periods,
  rooms,
  teachers,
  preselectedPeriodId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  semesterId: number;
  assignments: Assignment[];
  periods: Period[];
  rooms: Room[];
  teachers: ScheduleOptionsData['teachers'];
  preselectedPeriodId: number | null;
  onSaved: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ScheduleLessonFormValues>({
    resolver: zodResolver(scheduleLessonSchema),
    defaultValues: {
      assignment_id: 0,
      period_id: preselectedPeriodId ?? 0,
      room_id: 0,
      teacher_id: null,
    },
  });

  const selectedAssignmentId = watch('assignment_id');
  const selectedAssignment = useMemo(
    () => assignments.find((a) => a.id === selectedAssignmentId),
    [assignments, selectedAssignmentId]
  );

  const filteredPeriods = useMemo(() => {
    const classRegime = selectedAssignment?.academic_class?.regime;
    if (!classRegime) return periods;
    return periods.filter((p) => p.regime === classRegime);
  }, [periods, selectedAssignment]);

  useEffect(() => {
    if (open) {
      setServerError(null);
      const defaultAssign = assignments.find(
        (a) => (a.schedules_count ?? 0) < a.weekly_lessons && a.teacher_id
      ) ?? assignments[0];

      reset({
        assignment_id: defaultAssign?.id ?? 0,
        period_id: preselectedPeriodId ?? 0,
        room_id: 0,
        teacher_id: defaultAssign?.teacher_id ?? null,
      });
    }
  }, [open, assignments, preselectedPeriodId, reset]);

  useEffect(() => {
    if (selectedAssignment) {
      setValue('teacher_id', selectedAssignment.teacher_id ?? null);
    }
  }, [selectedAssignment, setValue]);

  const onSubmit = async (values: ScheduleLessonFormValues) => {
    setServerError(null);
    try {
      await schedulesService.create({
        semester_id: semesterId,
        assignment_id: values.assignment_id,
        period_id: values.period_id,
        room_id: values.room_id,
        teacher_id: values.teacher_id ?? null,
      });
      toast.success('Aula adicionada ao horário com sucesso.');
      onOpenChange(false);
      await onSaved();
    } catch (error) {
      setServerError(
        error instanceof ApiClientError
          ? error.message
          : 'Não foi possível agendar a aula.'
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar Aula Manual</DialogTitle>
          <DialogDescription>
            Todas as regras de choque horário, lotação, tipologia e indisponibilidade são validadas pelo servidor.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {serverError && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-1.5">
            <Label>Atribuição (Turma · Disciplina · Docente)</Label>
            <Controller
              name="assignment_id"
              control={control}
              render={({ field }) => (
                <Select
                  value={field.value ? String(field.value) : ''}
                  onValueChange={(v) => field.onChange(Number(v))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccione a atribuição" />
                  </SelectTrigger>
                  <SelectContent>
                    {assignments.map((a) => (
                      <SelectItem key={a.id} value={String(a.id)}>
                        {a.academic_class?.code} · {a.subject?.name} ({a.schedules_count ?? 0}/
                        {a.weekly_lessons}) — {a.teacher?.name ?? 'Sem docente'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.assignment_id && (
              <p className="text-xs text-destructive">{errors.assignment_id.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Período Horário</Label>
            <Controller
              name="period_id"
              control={control}
              render={({ field }) => (
                <Select
                  value={field.value ? String(field.value) : ''}
                  onValueChange={(v) => field.onChange(Number(v))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccione o período" />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredPeriods.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {DAYS_OF_WEEK[p.day_of_week]} · {p.start_time}–{p.end_time} (
                        {REGIME_LABELS[p.regime]})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.period_id && (
              <p className="text-xs text-destructive">{errors.period_id.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Sala</Label>
              <Controller
                name="room_id"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : ''}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccione a sala" />
                    </SelectTrigger>
                    <SelectContent>
                      {rooms.map((r) => (
                        <SelectItem key={r.id} value={String(r.id)}>
                          {r.code} · {r.type} ({r.capacity} lug.)
                          {!r.is_available ? ' [Indisp.]' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.room_id && (
                <p className="text-xs text-destructive">{errors.room_id.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Docente</Label>
              <Controller
                name="teacher_id"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : ''}
                    onValueChange={(v) => field.onChange(v ? Number(v) : null)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Docente da atribuição" />
                    </SelectTrigger>
                    <SelectContent>
                      {teachers.map((t) => (
                        <SelectItem key={t.id} value={String(t.id)}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'A validar e gravar...' : 'Adicionar Aula'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditLessonDialog({
  lesson,
  onOpenChange,
  periods,
  rooms,
  teachers,
  onRequestDelete,
  onSaved,
}: {
  lesson: ScheduleEntry | null;
  onOpenChange: (open: boolean) => void;
  periods: Period[];
  rooms: Room[];
  teachers: ScheduleOptionsData['teachers'];
  onRequestDelete: (lesson: ScheduleEntry) => void;
  onSaved: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ScheduleUpdateLessonFormValues>({
    resolver: zodResolver(scheduleUpdateLessonSchema),
    defaultValues: {
      period_id: 0,
      room_id: 0,
      teacher_id: null,
    },
  });

  useEffect(() => {
    if (lesson) {
      setServerError(null);
      reset({
        period_id: lesson.period_id,
        room_id: lesson.room_id,
        teacher_id: lesson.teacher_id,
      });
    }
  }, [lesson, reset]);

  const compatiblePeriods = useMemo(() => {
    if (!lesson?.regime) return periods;
    return periods.filter((p) => p.regime === lesson.regime);
  }, [periods, lesson]);

  const onSubmit = async (values: ScheduleUpdateLessonFormValues) => {
    if (!lesson) return;
    setServerError(null);
    try {
      await schedulesService.update(lesson.id, {
        period_id: values.period_id,
        room_id: values.room_id,
        teacher_id: values.teacher_id ?? null,
      });
      toast.success('Aula movida/actualizada com sucesso.');
      onOpenChange(false);
      await onSaved();
    } catch (error) {
      setServerError(
        error instanceof ApiClientError
          ? error.message
          : 'Não foi possível actualizar a aula.'
      );
    }
  };

  return (
    <Dialog open={Boolean(lesson)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-primary" />
            Editar / Mover Aula
          </DialogTitle>
          <DialogDescription>
            {lesson?.subject_name} · Turma {lesson?.class_code} ({getDayLabel(lesson?.day_of_week)}{' '}
            {lesson?.start_time}–{lesson?.end_time})
          </DialogDescription>
        </DialogHeader>

        {lesson && (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {serverError && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label>Período Horário</Label>
              <Controller
                name="period_id"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : ''}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccione o período" />
                    </SelectTrigger>
                    <SelectContent>
                      {compatiblePeriods.map((p) => (
                        <SelectItem key={p.id} value={String(p.id)}>
                          {DAYS_OF_WEEK[p.day_of_week]} · {p.start_time}–{p.end_time}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.period_id && (
                <p className="text-xs text-destructive">{errors.period_id.message}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Sala</Label>
                <Controller
                  name="room_id"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value ? String(field.value) : ''}
                      onValueChange={(v) => field.onChange(Number(v))}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccione a sala" />
                      </SelectTrigger>
                      <SelectContent>
                        {rooms.map((r) => (
                          <SelectItem key={r.id} value={String(r.id)}>
                            {r.code} · {r.type} ({r.capacity} lug.)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.room_id && (
                  <p className="text-xs text-destructive">{errors.room_id.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Docente</Label>
                <Controller
                  name="teacher_id"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value ? String(field.value) : ''}
                      onValueChange={(v) => field.onChange(v ? Number(v) : null)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccione o docente" />
                      </SelectTrigger>
                      <SelectContent>
                        {teachers.map((t) => (
                          <SelectItem key={t.id} value={String(t.id)}>
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  onOpenChange(false);
                  onRequestDelete(lesson);
                }}
              >
                <Trash2 className="h-4 w-4" />
                Remover Aula
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'A guardar...' : 'Guardar Alterações'}
                </Button>
              </div>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ScheduleBuilderPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isDirector = user?.role === 'director';

  const [semesterId, setSemesterId] = useState<string>('');
  const [courseFilter, setCourseFilter] = useState<string>(
    isDirector && user?.course_id ? String(user.course_id) : FILTER_ALL
  );
  const [regimeFilter, setRegimeFilter] = useState<string>(FILTER_ALL);
  const [classFilter, setClassFilter] = useState<string>(FILTER_ALL);

  // Generator controls
  const [mode, setMode] = useState<'missing_only' | 'regenerate'>('missing_only');
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [runAsync, setRunAsync] = useState(false);
  const [activeRun, setActiveRun] = useState<ScheduleGenerationRun | null>(null);
  const [validationResult, setValidationResult] = useState<ScheduleValidationResult | null>(null);

  // Dialog states
  const [createOpen, setCreateOpen] = useState(false);
  const [preselectedPeriodId, setPreselectedPeriodId] = useState<number | null>(null);
  const [editingLesson, setEditingLesson] = useState<ScheduleEntry | null>(null);
  const [deletingLesson, setDeletingLesson] = useState<ScheduleEntry | null>(null);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  const optionsQuery = useQuery({
    queryKey: ['schedule-options', semesterId],
    queryFn: ({ signal }) =>
      schedulesService.options(
        { semester_id: semesterId || undefined },
        signal
      ),
  });

  useEffect(() => {
    if (!semesterId && optionsQuery.data?.active_semester_id) {
      setSemesterId(String(optionsQuery.data.active_semester_id));
    }
  }, [optionsQuery.data, semesterId]);

  useEffect(() => {
    if (isDirector && user?.course_id) {
      setCourseFilter(String(user.course_id));
    }
  }, [isDirector, user?.course_id]);

  const effectiveCourseId =
    isDirector && user?.course_id
      ? String(user.course_id)
      : courseFilter !== FILTER_ALL
        ? courseFilter
        : undefined;

  const schedulesQuery = useQuery({
    queryKey: [
      'schedules-list',
      semesterId,
      effectiveCourseId ?? 'all',
      regimeFilter,
      classFilter,
    ],
    enabled: Boolean(semesterId),
    queryFn: ({ signal }) =>
      schedulesService.list(
        {
          semester_id: semesterId,
          course_id: effectiveCourseId,
          regime: regimeFilter !== FILTER_ALL ? regimeFilter : undefined,
          academic_class_id: classFilter !== FILTER_ALL ? classFilter : undefined,
        },
        signal
      ),
  });

  const conflictsQuery = useQuery({
    queryKey: ['schedules-conflicts', semesterId, effectiveCourseId ?? 'all'],
    enabled: Boolean(semesterId),
    queryFn: ({ signal }) =>
      schedulesService.conflicts(
        {
          semester_id: semesterId,
          course_id: effectiveCourseId,
        },
        signal
      ),
  });

  // Poll queued/processing background runs automatically
  const polledRunQuery = useQuery({
    queryKey: ['schedule-run', activeRun?.id],
    enabled: Boolean(
      activeRun && (activeRun.status === 'queued' || activeRun.status === 'processing')
    ),
    queryFn: ({ signal }) => schedulesService.getRun(activeRun!.id, signal),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'queued' || status === 'processing' ? 1500 : false;
    },
  });

  useEffect(() => {
    if (polledRunQuery.data) {
      setActiveRun(polledRunQuery.data);
      if (
        polledRunQuery.data.status !== 'queued' &&
        polledRunQuery.data.status !== 'processing'
      ) {
        void refreshAll();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polledRunQuery.data]);

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['schedules-list'] }),
      queryClient.invalidateQueries({ queryKey: ['schedules-conflicts'] }),
      queryClient.invalidateQueries({ queryKey: ['schedule-options'] }),
    ]);
  };

  const previewMutation = useMutation({
    mutationFn: () =>
      schedulesService.preview({
        semester_id: Number(semesterId),
        course_id: effectiveCourseId ? Number(effectiveCourseId) : null,
        regime: regimeFilter !== FILTER_ALL ? (regimeFilter as Regime) : null,
        mode,
        replace_existing: mode === 'regenerate' ? true : false,
      }),
    onSuccess: (res) => {
      setActiveRun(res.data);
      toast.success(res.message ?? 'Simulação concluída.');
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Falha na simulação.');
    },
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      schedulesService.generate({
        semester_id: Number(semesterId),
        course_id: effectiveCourseId ? Number(effectiveCourseId) : null,
        regime: regimeFilter !== FILTER_ALL ? (regimeFilter as Regime) : null,
        mode,
        preview_only: false,
        replace_existing: mode === 'regenerate' ? confirmReplace : false,
        async: runAsync,
      }),
    onSuccess: async (res) => {
      setActiveRun(res.data);
      toast.success(res.message ?? 'Motor executado.');
      if (res.data.status !== 'queued' && res.data.status !== 'processing') {
        await refreshAll();
      }
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Erro ao gerar horário.');
    },
  });

  const applyRunMutation = useMutation({
    mutationFn: (run: ScheduleGenerationRun) =>
      schedulesService.applyRun(run.id, run.mode === 'regenerate'),
    onSuccess: async (res) => {
      setActiveRun(res.data);
      toast.success(res.message ?? 'Horário aplicado com sucesso.');
      await refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Erro ao aplicar simulação.');
    },
  });

  const validateMutation = useMutation({
    mutationFn: () =>
      schedulesService.validate({
        semester_id: Number(semesterId),
        course_id: effectiveCourseId ? Number(effectiveCourseId) : null,
      }),
    onSuccess: (res) => {
      setValidationResult(res);
      if (res.valid && res.incomplete_assignments_count === 0) {
        toast.success('Horário íntegro e pronto para validação/publicação.');
      } else {
        toast.warning('Validação concluída com alertas ou pendências.');
      }
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Erro ao validar horário.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => schedulesService.remove(id),
    onSuccess: async () => {
      toast.success('Aula removida com sucesso.');
      setDeletingLesson(null);
      await refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Não foi possível remover a aula.');
    },
  });

  const clearMutation = useMutation({
    mutationFn: () =>
      schedulesService.clear({
        semester_id: Number(semesterId),
        course_id: effectiveCourseId ? Number(effectiveCourseId) : null,
        regime: regimeFilter !== FILTER_ALL ? (regimeFilter as Regime) : null,
        confirm: true,
      }),
    onSuccess: async (res) => {
      toast.success(res.message ?? 'Horário limpo com sucesso.');
      setClearDialogOpen(false);
      setActiveRun(null);
      setValidationResult(null);
      await refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Não foi possível limpar o âmbito.');
    },
  });

  const options = optionsQuery.data;
  const availableClasses = useMemo(() => {
    if (!options?.classes) return [];
    return options.classes.filter((c) => {
      if (effectiveCourseId && String(c.course_id) !== effectiveCourseId) return false;
      if (regimeFilter !== FILTER_ALL && c.regime !== regimeFilter) return false;
      return true;
    });
  }, [options, effectiveCourseId, regimeFilter]);

  const scopedAssignments = useMemo(() => {
    if (!options?.assignments) return [];
    return options.assignments.filter((a) => {
      if (effectiveCourseId && String(a.academic_class?.course_id) !== effectiveCourseId) {
        return false;
      }
      if (regimeFilter !== FILTER_ALL && a.academic_class?.regime !== regimeFilter) {
        return false;
      }
      if (classFilter !== FILTER_ALL && String(a.academic_class_id) !== classFilter) {
        return false;
      }
      return true;
    });
  }, [options, effectiveCourseId, regimeFilter, classFilter]);

  const combinedLessons = useMemo(() => {
    const saved = schedulesQuery.data?.data ?? [];
    if (
      activeRun &&
      activeRun.preview_only &&
      !activeRun.applied_at &&
      Array.isArray(activeRun.proposed_schedules) &&
      activeRun.proposed_schedules.length > 0
    ) {
      const previewEntries = previewItemsToScheduleEntries(
        activeRun.proposed_schedules,
        Number(semesterId || activeRun.semester_id)
      ).filter((p) => {
        if (classFilter !== FILTER_ALL && String(p.academic_class_id) !== classFilter) {
          return false;
        }
        return true;
      });

      if (activeRun.mode === 'regenerate') {
        return previewEntries;
      }
      return [...saved, ...previewEntries];
    }
    return saved;
  }, [schedulesQuery.data, activeRun, semesterId, classFilter]);

  const handleEmptySlotClick = (dayOfWeek: number, startTime: string, endTime: string) => {
    const matchingPeriod = options?.periods.find(
      (p) =>
        p.day_of_week === dayOfWeek &&
        p.start_time.slice(0, 5) === startTime &&
        p.end_time.slice(0, 5) === endTime &&
        (regimeFilter === FILTER_ALL || p.regime === regimeFilter)
    );
    setPreselectedPeriodId(matchingPeriod?.id ?? null);
    setCreateOpen(true);
  };

  const handleFullCalendarDrop = async (
    lesson: ScheduleEntry,
    targetDay: number,
    targetTime: string
  ) => {
    const targetPeriod = options?.periods.find(
      (p) =>
        p.day_of_week === targetDay &&
        p.start_time.slice(0, 5) === targetTime &&
        (!lesson.regime || p.regime === lesson.regime)
    );

    if (!targetPeriod) {
      toast.error(
        `Não existe período definido do regime ${lesson.regime ?? ''} às ${targetTime} de ${getDayLabel(targetDay)}.`
      );
      return;
    }

    try {
      await schedulesService.update(lesson.id, {
        period_id: targetPeriod.id,
        room_id: lesson.room_id,
        teacher_id: lesson.teacher_id,
      });
      toast.success('Aula movida no calendário com sucesso.');
      await refreshAll();
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : 'Conflito detectado ao mover a aula.'
      );
    }
  };

  if (optionsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <LoadingState rows={6} heightClass="h-14" />
      </div>
    );
  }

  if (optionsQuery.isError) {
    return (
      <ErrorState
        message={
          optionsQuery.error instanceof ApiClientError
            ? optionsQuery.error.message
            : 'Não foi possível carregar os dados do motor de horários.'
        }
        onRetry={() => void optionsQuery.refetch()}
      />
    );
  }

  const conflicts = conflictsQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      {/* Cabeçalho Institucional */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Elaborar e Gerar Horário
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Motor inteligente em 2 fases (MRV + Pesquisa Local), detecção de conflitos reais e ajuste manual interactivo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={!semesterId || validateMutation.isPending}
            onClick={() => validateMutation.mutate()}
          >
            <ShieldCheck className="h-4 w-4" />
            Validar Horário
          </Button>
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            disabled={!semesterId || scopedAssignments.length === 0}
            onClick={() => {
              setPreselectedPeriodId(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Adicionar Aula
          </Button>
        </div>
      </div>

      {/* Painel do Motor Inteligente e Filtros */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-primary" />
                Configuração do Âmbito e Motor de Geração
              </CardTitle>
              <CardDescription>
                Seleccione o semestre, curso e regime. Por defeito, o motor preserva aulas existentes e preenche apenas blocos em falta.
              </CardDescription>
            </div>
            <Badge variant={conflicts.length > 0 ? 'destructive' : 'secondary'}>
              {conflicts.length} conflito(s) no âmbito
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Semestre Lectivo</Label>
              <Select
                value={semesterId}
                onValueChange={(v) => {
                  setSemesterId(v);
                  setActiveRun(null);
                  setValidationResult(null);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccione o semestre" />
                </SelectTrigger>
                <SelectContent>
                  {(options?.semesters ?? []).map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name} {s.is_active ? '(Activo)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Curso</Label>
              <Select
                value={isDirector && user?.course_id ? String(user.course_id) : courseFilter}
                disabled={isDirector}
                onValueChange={(v) => {
                  setCourseFilter(v);
                  setClassFilter(FILTER_ALL);
                  setActiveRun(null);
                  setValidationResult(null);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccione o curso" />
                </SelectTrigger>
                <SelectContent>
                  {!isDirector && <SelectItem value={FILTER_ALL}>Todos os cursos</SelectItem>}
                  {(options?.courses ?? []).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.code} · {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Regime</Label>
              <Select
                value={regimeFilter}
                onValueChange={(v) => {
                  setRegimeFilter(v);
                  setClassFilter(FILTER_ALL);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={FILTER_ALL}>Todos os regimes</SelectItem>
                  <SelectItem value="laboral">Laboral</SelectItem>
                  <SelectItem value="pos-laboral">Pós-laboral</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Filtrar Turma na Grelha</Label>
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={FILTER_ALL}>Todas as turmas</SelectItem>
                  {availableClasses.map((cl) => (
                    <SelectItem key={cl.id} value={String(cl.id)}>
                      {cl.code} ({cl.year}.º ano · {REGIME_LABELS[cl.regime]})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 rounded-lg border border-border bg-muted/25 p-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Modo de Geração</Label>
              <Select
                value={mode}
                onValueChange={(v) => {
                  setMode(v as 'missing_only' | 'regenerate');
                  setConfirmReplace(false);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="missing_only">
                    Completar em falta (preservar existentes)
                  </SelectItem>
                  <SelectItem value="regenerate">
                    Regenerar âmbito (substituir existentes)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
              <div>
                <p className="text-xs font-medium text-foreground">Execução em Fila</p>
                <p className="text-[11px] text-muted-foreground">
                  Recomendado para geração global multi-curso
                </p>
              </div>
              <Switch checked={runAsync} onCheckedChange={setRunAsync} />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="gap-1.5"
                disabled={!semesterId || previewMutation.isPending || generateMutation.isPending}
                onClick={() => previewMutation.mutate()}
              >
                {previewMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
                Simular
              </Button>
              <Button
                type="button"
                className="gap-1.5"
                disabled={
                  !semesterId ||
                  generateMutation.isPending ||
                  previewMutation.isPending ||
                  (mode === 'regenerate' && !confirmReplace)
                }
                onClick={() => generateMutation.mutate()}
              >
                {generateMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Gerar e Aplicar
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="gap-1.5 text-destructive hover:text-destructive"
                disabled={!semesterId || (schedulesQuery.data?.data?.length ?? 0) === 0}
                onClick={() => setClearDialogOpen(true)}
              >
                <Trash2 className="h-4 w-4" />
                Limpar
              </Button>
            </div>

            {mode === 'regenerate' && (
              <div className="md:col-span-3 flex items-center justify-between gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
                <span className="font-medium text-amber-900 dark:text-amber-200">
                  Atenção: O modo &quot;Regenerar âmbito&quot; substitui as aulas já existentes do curso/regime seleccionado (mantendo outros cursos intactos).
                </span>
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-foreground">
                  <input
                    type="checkbox"
                    checked={confirmReplace}
                    onChange={(e) => setConfirmReplace(e.target.checked)}
                    className="h-4 w-4 rounded border-border"
                  />
                  Confirmar substituição
                </label>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Resultado da Execução / Simulação + Diagnóstico de Aulas Não Alocadas */}
      {activeRun && (
        <Card className="border-primary/30">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Gauge className="h-5 w-5 text-primary" />
                <div>
                  <CardTitle className="text-base">
                    {activeRun.preview_only && !activeRun.applied_at
                      ? 'Pré-visualização do Motor Inteligente'
                      : 'Resultado da Geração Automática'}
                  </CardTitle>
                  <CardDescription>
                    Execução #{activeRun.id} · {activeRun.placed_lessons} de {activeRun.total_lessons} aula(s) alocada(s)
                  </CardDescription>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={RUN_STATUS_META[activeRun.status].badgeVariant}>
                  {RUN_STATUS_META[activeRun.status].label}
                </Badge>

                {activeRun.preview_only &&
                  !activeRun.applied_at &&
                  (activeRun.proposed_schedules?.length ?? 0) > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={applyRunMutation.isPending}
                      onClick={() => applyRunMutation.mutate(activeRun)}
                      className="gap-1.5"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {applyRunMutation.isPending ? 'A gravar...' : 'Aplicar Simulação'}
                    </Button>
                  )}

                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setActiveRun(null)}
                >
                  Fechar resumo
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {activeRun.quality_metrics && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-md border border-border bg-muted/30 p-2.5">
                  <p className="text-[11px] text-muted-foreground">Índice de Qualidade</p>
                  <p className="text-lg font-bold text-primary">
                    {activeRun.quality_score ?? 0}%
                  </p>
                </div>
                <div className="rounded-md border border-border bg-muted/30 p-2.5">
                  <p className="text-[11px] text-muted-foreground">Cobertura</p>
                  <p className="text-lg font-bold text-foreground">
                    {activeRun.quality_metrics.completion_rate}%
                  </p>
                </div>
                <div className="rounded-md border border-border bg-muted/30 p-2.5">
                  <p className="text-[11px] text-muted-foreground">Lacunas Turmas</p>
                  <p className="text-lg font-bold text-foreground">
                    {activeRun.quality_metrics.class_gaps}
                  </p>
                </div>
                <div className="rounded-md border border-border bg-muted/30 p-2.5">
                  <p className="text-[11px] text-muted-foreground">Lacunas Docentes</p>
                  <p className="text-lg font-bold text-foreground">
                    {activeRun.quality_metrics.teacher_gaps}
                  </p>
                </div>
                <div className="rounded-md border border-border bg-muted/30 p-2.5">
                  <p className="text-[11px] text-muted-foreground">Repetições Excessivas</p>
                  <p className="text-lg font-bold text-foreground">
                    {activeRun.quality_metrics.excessive_daily_repeats}
                  </p>
                </div>
                <div className="rounded-md border border-border bg-muted/30 p-2.5">
                  <p className="text-[11px] text-muted-foreground">Trocas de Sala</p>
                  <p className="text-lg font-bold text-foreground">
                    {activeRun.quality_metrics.room_switches}
                  </p>
                </div>
              </div>
            )}

            {activeRun.diagnostics && activeRun.diagnostics.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                  Diagnóstico de Aulas Não Colocadas ({activeRun.unplaced_lessons})
                </p>
                <div className="divide-y divide-border rounded-md border border-border">
                  {activeRun.diagnostics.map((d, idx) => (
                    <div
                      key={`${d.assignment_id}-${idx}`}
                      className="flex flex-col justify-between gap-2 p-3 text-xs sm:flex-row sm:items-center"
                    >
                      <div>
                        <p className="font-semibold text-foreground">
                          {d.subject_name} · Turma {d.class_code} ({d.missing_lessons} aula(s))
                        </p>
                        <p className="text-muted-foreground">{d.details}</p>
                      </div>
                      <Badge variant="outline" className="w-fit shrink-0">
                        {d.reason_label}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Relatório de Validação Pré-Publicação */}
      {validationResult && (
        <Alert variant={validationResult.valid ? 'default' : 'destructive'}>
          {validationResult.valid ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <XCircle className="h-4 w-4" />
          )}
          <AlertTitle>
            {validationResult.valid
              ? 'Validação Estrutural Aprovada'
              : 'Validação com Conflitos ou Sem Aulas'}
          </AlertTitle>
          <AlertDescription className="space-y-1 text-xs">
            <p>
              {validationResult.scheduled_lessons_count} aula(s) verificada(s) ·{' '}
              {validationResult.conflicts_count} conflito(s) ·{' '}
              {validationResult.incomplete_assignments_count} atribuição(ões) incompleta(s).
            </p>
            {validationResult.incomplete_assignments.slice(0, 4).map((inc) => (
              <p key={inc.assignment_id} className="text-muted-foreground">
                • {inc.class_code} / {inc.subject_name}: {inc.scheduled_lessons}/{inc.weekly_lessons}{' '}
                bloco(s) {inc.missing_teacher ? '(sem docente atribuído)' : ''}
              </p>
            ))}
          </AlertDescription>
        </Alert>
      )}

      {/* Lista de Conflitos Existentes */}
      {conflicts.length > 0 && (
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Conflitos Detectados no Horário ({conflicts.length})</AlertTitle>
          <AlertDescription>
            <ul className="mt-2 space-y-1 text-xs">
              {conflicts.slice(0, 6).map((c, idx) => (
                <li key={`${c.schedule_id}-${c.code}-${idx}`}>
                  <strong>{c.label}:</strong> {c.message}
                </li>
              ))}
              {conflicts.length > 6 && (
                <li className="italic">E mais {conflicts.length - 6} conflito(s)...</li>
              )}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {/* Grelha / Calendário Interactivo */}
      {schedulesQuery.isLoading ? (
        <LoadingState rows={6} heightClass="h-14" />
      ) : schedulesQuery.isError ? (
        <ErrorState
          message={
            schedulesQuery.error instanceof ApiClientError
              ? schedulesQuery.error.message
              : 'Erro ao carregar os horários do semestre.'
          }
          onRetry={() => void schedulesQuery.refetch()}
        />
      ) : (
        <AcademicCalendarBoard
          lessons={combinedLessons}
          periods={options?.periods ?? []}
          regimeFilter={regimeFilter}
          viewContext={classFilter !== FILTER_ALL ? 'class' : 'course'}
          editable
          onSelectLesson={(lesson) => setEditingLesson(lesson)}
          onEmptySlotClick={handleEmptySlotClick}
          onFullCalendarDrop={handleFullCalendarDrop}
        />
      )}

      {/* Diálogos de Criação, Edição e Confirmação */}
      {semesterId && (
        <ManualCreateLessonDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          semesterId={Number(semesterId)}
          assignments={scopedAssignments}
          periods={options?.periods ?? []}
          rooms={options?.rooms ?? []}
          teachers={options?.teachers ?? []}
          preselectedPeriodId={preselectedPeriodId}
          onSaved={refreshAll}
        />
      )}

      <EditLessonDialog
        lesson={editingLesson}
        onOpenChange={(open) => !open && setEditingLesson(null)}
        periods={options?.periods ?? []}
        rooms={options?.rooms ?? []}
        teachers={options?.teachers ?? []}
        onRequestDelete={(lesson) => setDeletingLesson(lesson)}
        onSaved={refreshAll}
      />

      <ConfirmDialog
        open={Boolean(deletingLesson)}
        onOpenChange={(open) => !open && setDeletingLesson(null)}
        title="Remover Aula do Horário"
        description={
          deletingLesson
            ? `Confirma a remoção de ${deletingLesson.subject_name} (${deletingLesson.class_code}) em ${getDayLabel(deletingLesson.day_of_week)} ${deletingLesson.start_time}?`
            : ''
        }
        confirmLabel="Remover Aula"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => deletingLesson && deleteMutation.mutate(deletingLesson.id)}
      />

      <ConfirmDialog
        open={clearDialogOpen}
        onOpenChange={setClearDialogOpen}
        title="Limpar Horários do Âmbito"
        description="Esta acção remove todas as aulas agendadas para o semestre, curso e regime actualmente filtrados. Deseja continuar?"
        confirmLabel="Sim, Limpar Âmbito"
        variant="destructive"
        isPending={clearMutation.isPending}
        onConfirm={() => clearMutation.mutate()}
      />
    </div>
  );
}
