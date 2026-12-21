import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  AlertCircle,
  ClipboardCheck,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import {
  DataTablePagination,
  DataTableToolbar,
} from '@/components/shared/DataTableControls';
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/StateFeedback';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { ApiClientError } from '@/lib/http';
import {
  assignmentCreateSchema,
  assignmentUpdateSchema,
  type AssignmentCreateFormValues,
  type AssignmentUpdateFormValues,
} from '@/lib/validation';
import { assignmentsService } from '@/services/academic.service';
import {
  REGIME_LABELS,
  type Assignment,
  type AssignmentOptionsData,
} from '@/types/api';

const FILTER_ALL = '__all__';
const SELECT_NONE = '__none__';

function AssignmentPlanDialog({
  open,
  onOpenChange,
  options,
  defaultSemesterId,
  isAdmin,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: AssignmentOptionsData | undefined;
  defaultSemesterId: number | null;
  isAdmin: boolean;
  onSaved: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<AssignmentCreateFormValues>({
    resolver: zodResolver(assignmentCreateSchema),
    defaultValues: {
      semester_id: defaultSemesterId ?? 0,
      academic_class_id: 0,
      subject_id: 0,
      weekly_lessons: 4,
      teacher_id: null,
    },
  });

  useEffect(() => {
    if (!open || !options) return;
    setServerError(null);
    const firstSubject = options.subjects[0];
    reset({
      semester_id: defaultSemesterId ?? options.semesters[0]?.id ?? 0,
      academic_class_id: options.classes[0]?.id ?? 0,
      subject_id: firstSubject?.id ?? 0,
      weekly_lessons: firstSubject?.weekly_hours ?? 4,
      teacher_id: null,
    });
  }, [open, options, defaultSemesterId, reset]);

  const selectedSubjectId = watch('subject_id');
  const selectedSubject = options?.subjects.find((s) => s.id === selectedSubjectId);

  const onSubmit = async (values: AssignmentCreateFormValues) => {
    setServerError(null);
    try {
      await assignmentsService.create({
        semester_id: values.semester_id,
        academic_class_id: values.academic_class_id,
        subject_id: values.subject_id,
        weekly_lessons: values.weekly_lessons,
        teacher_id: isAdmin ? (values.teacher_id ?? null) : null,
      });
      toast.success('Disciplina adicionada ao plano da turma.');
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível criar a atribuição.');
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            Adicionar Disciplina ao Plano da Turma
          </DialogTitle>
          <DialogDescription>
            Associe uma disciplina à turma para o semestre seleccionado. Cada disciplina pode figurar apenas uma vez por turma e semestre.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError && (
            <div className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Semestre</Label>
              <Controller
                control={control}
                name="semester_id"
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : ''}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {options?.semesters.map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>
                          {s.name} {s.is_active ? '(Activo)' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.semester_id && (
                <p className="text-xs text-destructive">{errors.semester_id.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Turma</Label>
              <Controller
                control={control}
                name="academic_class_id"
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : ''}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {options?.classes.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.code} · {c.course?.code} ({REGIME_LABELS[c.regime]})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.academic_class_id && (
                <p className="text-xs text-destructive">
                  {errors.academic_class_id.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Disciplina</Label>
              <Controller
                control={control}
                name="subject_id"
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : ''}
                    onValueChange={(v) => {
                      const nextId = Number(v);
                      field.onChange(nextId);
                      const subj = options?.subjects.find((s) => s.id === nextId);
                      if (subj) {
                        setValue('weekly_lessons', subj.weekly_hours);
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {options?.subjects.map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>
                          {s.code} · {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {selectedSubject?.department && (
                <p className="text-xs text-muted-foreground">
                  Departamento: {selectedSubject.department.name}
                </p>
              )}
              {errors.subject_id && (
                <p className="text-xs text-destructive">{errors.subject_id.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="assign-weekly">Aulas / sem</Label>
              <Input
                id="assign-weekly"
                type="number"
                min={1}
                max={20}
                {...register('weekly_lessons', { valueAsNumber: true })}
              />
              {errors.weekly_lessons && (
                <p className="text-xs text-destructive">{errors.weekly_lessons.message}</p>
              )}
            </div>
          </div>

          {isAdmin && options && (
            <div className="space-y-1.5">
              <Label>Docente (opcional — ou delegar ao Chefe)</Label>
              <Controller
                control={control}
                name="teacher_id"
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : SELECT_NONE}
                    onValueChange={(v) =>
                      field.onChange(v === SELECT_NONE ? null : Number(v))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Por afectar pelo Chefe" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SELECT_NONE}>Por afectar posteriormente</SelectItem>
                      {options.teachers.map((t) => (
                        <SelectItem key={t.id} value={String(t.id)}>
                          {t.code} · {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'A adicionar...' : 'Adicionar ao plano'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditLessonsDialog({
  assignment,
  onClose,
  onSaved,
}: {
  assignment: Assignment | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AssignmentUpdateFormValues>({
    resolver: zodResolver(assignmentUpdateSchema),
    defaultValues: { weekly_lessons: 4 },
  });

  useEffect(() => {
    if (!assignment) return;
    setServerError(null);
    reset({ weekly_lessons: assignment.weekly_lessons });
  }, [assignment, reset]);

  const onSubmit = async (values: AssignmentUpdateFormValues) => {
    if (!assignment) return;
    setServerError(null);
    try {
      await assignmentsService.update(assignment.id, values);
      toast.success('Carga semanal actualizada com sucesso.');
      await onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível actualizar a carga semanal.');
      }
    }
  };

  return (
    <Dialog open={Boolean(assignment)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Editar Carga Semanal</DialogTitle>
          <DialogDescription>
            {assignment
              ? `${assignment.academic_class?.code} · ${assignment.subject?.name}`
              : ''}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError && (
            <div className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="edit-weekly">Blocos semanais</Label>
            <Input
              id="edit-weekly"
              type="number"
              min={1}
              max={20}
              {...register('weekly_lessons', { valueAsNumber: true })}
            />
            {errors.weekly_lessons && (
              <p className="text-xs text-destructive">{errors.weekly_lessons.message}</p>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'A guardar...' : 'Guardar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AssignTeacherDialog({
  assignment,
  teachers,
  onClose,
  onSaved,
}: {
  assignment: Assignment | null;
  teachers: AssignmentOptionsData['teachers'];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(SELECT_NONE);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!assignment) return;
    setServerError(null);
    setSelectedTeacherId(
      assignment.teacher_id ? String(assignment.teacher_id) : SELECT_NONE
    );
  }, [assignment]);

  const eligibleTeachers = useMemo(() => {
    if (!assignment?.subject) return teachers;
    const sameDep = teachers.filter(
      (t) => t.department_id === assignment.subject?.department_id
    );
    return sameDep.length > 0 ? sameDep : teachers;
  }, [assignment, teachers]);

  const mutation = useMutation({
    mutationFn: () => {
      if (!assignment) throw new Error('Atribuição inválida.');
      const nextTeacherId =
        selectedTeacherId === SELECT_NONE ? null : Number(selectedTeacherId);
      return assignmentsService.assignTeacher(assignment.id, nextTeacherId);
    },
    onSuccess: async () => {
      toast.success('Afectação docente actualizada com sucesso.');
      await onSaved();
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível afectar o docente.');
      }
    },
  });

  return (
    <Dialog open={Boolean(assignment)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" />
            Afectar Docente à Disciplina
          </DialogTitle>
          <DialogDescription>
            {assignment
              ? `${assignment.academic_class?.code} · ${assignment.subject?.name} (${assignment.subject?.department?.name ?? ''})`
              : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {serverError && (
            <div className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Docente responsável</Label>
            <Select value={selectedTeacherId} onValueChange={setSelectedTeacherId}>
              <SelectTrigger>
                <SelectValue placeholder="Seleccione um docente..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SELECT_NONE}>Sem docente afecto</SelectItem>
                {eligibleTeachers.map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    {t.code} · {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Caso existam aulas já marcadas no horário, o sistema valida conflitos e indisponibilidades do docente antes de aplicar a alteração.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={mutation.isPending}
              onClick={() => {
                setServerError(null);
                mutation.mutate();
              }}
            >
              {mutation.isPending ? 'A validar...' : 'Guardar afectação'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function AssignmentsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const canManagePlan = user?.role === 'admin' || user?.role === 'director';
  const canAssignTeacher = user?.role === 'admin' || user?.role === 'chefe';

  const [semesterId, setSemesterId] = useState<string>('');
  const [classFilter, setClassFilter] = useState<string>(FILTER_ALL);
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [planOpen, setPlanOpen] = useState(false);
  const [editingLessons, setEditingLessons] = useState<Assignment | null>(null);
  const [assigningTeacher, setAssigningTeacher] = useState<Assignment | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Assignment | null>(null);

  const optionsQuery = useQuery({
    queryKey: ['assignments', 'options'],
    queryFn: ({ signal }) => assignmentsService.options(signal),
  });

  useEffect(() => {
    if (semesterId || !optionsQuery.data?.semesters.length) return;
    const active = optionsQuery.data.semesters.find((s) => s.is_active);
    setSemesterId(String(active?.id ?? optionsQuery.data.semesters[0].id));
  }, [semesterId, optionsQuery.data]);

  const assignmentsQuery = useQuery({
    queryKey: [
      'assignments',
      { semesterId, classFilter, unassignedOnly, search, page },
    ],
    queryFn: ({ signal }) =>
      assignmentsService.list(
        {
          semester_id: semesterId || undefined,
          academic_class_id: classFilter === FILTER_ALL ? undefined : classFilter,
          unassigned_only: unassignedOnly || undefined,
          search: search.trim() || undefined,
          page,
          per_page: 15,
        },
        signal
      ),
    enabled: Boolean(semesterId) || Boolean(optionsQuery.isFetched),
    placeholderData: keepPreviousData,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['assignments'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const deleteMutation = useMutation({
    mutationFn: (id: number) => assignmentsService.remove(id),
    onSuccess: async () => {
      toast.success('Atribuição removida do plano curricular.');
      setConfirmDelete(null);
      await invalidate();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Não foi possível remover a atribuição.');
    },
  });

  const options = optionsQuery.data;
  const items = assignmentsQuery.data?.data ?? [];
  const meta = assignmentsQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Atribuições Académicas
          </h1>
          <p className="text-sm text-muted-foreground">
            {user?.role === 'director'
              ? 'Defina o plano curricular semanal das turmas do seu curso.'
              : user?.role === 'chefe'
                ? 'Affecte docentes do seu departamento às disciplinas solicitadas pelos cursos.'
                : 'Planeamento curricular das turmas e afectação de docentes por semestre.'}
          </p>
        </div>
        {canManagePlan && (
          <Button
            onClick={() => setPlanOpen(true)}
            disabled={!options || options.classes.length === 0 || options.subjects.length === 0}
            className="gap-2 self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            Adicionar ao plano
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Plano Semestral Turma–Disciplina–Docente</CardTitle>
          <CardDescription>
            Seleccione o semestre e filtre por turma ou atribuições pendentes de docente.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <DataTableToolbar
            searchValue={search}
            onSearchChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            searchPlaceholder="Pesquisar disciplina, turma ou docente..."
            filters={
              <div className="flex flex-wrap items-center gap-2">
                {options && options.semesters.length > 0 && (
                  <Select
                    value={semesterId}
                    onValueChange={(v) => {
                      setSemesterId(v);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger className="w-[210px]" aria-label="Semestre">
                      <SelectValue placeholder="Semestre" />
                    </SelectTrigger>
                    <SelectContent>
                      {options.semesters.map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>
                          {s.name} {s.is_active ? '(Activo)' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {options && options.classes.length > 0 && (
                  <Select
                    value={classFilter}
                    onValueChange={(v) => {
                      setClassFilter(v);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger className="w-[190px]" aria-label="Filtrar por turma">
                      <SelectValue placeholder="Turma" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={FILTER_ALL}>Todas as turmas</SelectItem>
                      {options.classes.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.code} · {c.course?.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                <label className="flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-xs font-medium cursor-pointer">
                  <Switch
                    checked={unassignedOnly}
                    onCheckedChange={(v) => {
                      setUnassignedOnly(v);
                      setPage(1);
                    }}
                  />
                  Sem docente
                </label>
              </div>
            }
          />

          {assignmentsQuery.isLoading || optionsQuery.isLoading ? (
            <LoadingState rows={5} />
          ) : assignmentsQuery.isError ? (
            <ErrorState
              message={
                assignmentsQuery.error instanceof Error
                  ? assignmentsQuery.error.message
                  : 'Não foi possível carregar as atribuições.'
              }
              onRetry={() => assignmentsQuery.refetch()}
              isRetrying={assignmentsQuery.isFetching}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="Nenhuma atribuição encontrada"
              description={
                canManagePlan
                  ? 'Adicione disciplinas ao plano curricular das turmas para iniciar o semestre.'
                  : 'Não existem disciplinas atribuídas no seu âmbito para os filtros seleccionados.'
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Turma</TableHead>
                      <TableHead>Disciplina</TableHead>
                      <TableHead>Departamento</TableHead>
                      <TableHead className="text-right">Carga</TableHead>
                      <TableHead>Docente Afecto</TableHead>
                      <TableHead className="text-right">Acções</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <div className="font-mono text-xs font-semibold text-primary">
                            {item.academic_class?.code ?? '—'}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {item.academic_class?.course?.name}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">
                            {item.subject?.name ?? '—'}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {item.subject?.code} · {item.subject?.required_room_type}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {item.subject?.department?.name ?? '—'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs">
                          <span className="font-medium">{item.weekly_lessons}</span> aula(s)
                          {typeof item.schedules_count === 'number' && item.schedules_count > 0 && (
                            <div className="text-[11px] text-muted-foreground">
                              {item.schedules_count} marcada(s)
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          {item.teacher ? (
                            <div className="text-sm font-medium text-foreground">
                              {item.teacher.name}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                              <span className="h-2 w-2 rounded-sm bg-amber-600" />
                              Por definir
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Acções para ${item.subject?.name}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {canAssignTeacher && (
                                <DropdownMenuItem
                                  onClick={() => setAssigningTeacher(item)}
                                >
                                  <UserPlus className="mr-2 h-4 w-4" />
                                  {item.teacher ? 'Alterar docente' : 'Afectar docente'}
                                </DropdownMenuItem>
                              )}
                              {canManagePlan && (
                                <>
                                  <DropdownMenuItem
                                    onClick={() => setEditingLessons(item)}
                                  >
                                    <Pencil className="mr-2 h-4 w-4" />
                                    Editar carga semanal
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onClick={() => setConfirmDelete(item)}
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Remover do plano
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {meta && (
                <DataTablePagination
                  currentPage={meta.current_page}
                  lastPage={meta.last_page}
                  total={meta.total}
                  onPageChange={setPage}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      <AssignmentPlanDialog
        open={planOpen}
        onOpenChange={setPlanOpen}
        options={options}
        defaultSemesterId={semesterId ? Number(semesterId) : null}
        isAdmin={user?.role === 'admin'}
        onSaved={invalidate}
      />

      <EditLessonsDialog
        assignment={editingLessons}
        onClose={() => setEditingLessons(null)}
        onSaved={invalidate}
      />

      <AssignTeacherDialog
        assignment={assigningTeacher}
        teachers={options?.teachers ?? []}
        onClose={() => setAssigningTeacher(null)}
        onSaved={invalidate}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Remover atribuição?"
        description={`Pretende remover «${confirmDelete?.subject?.name}» do plano da turma «${confirmDelete?.academic_class?.code}»?`}
        confirmLabel="Remover"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}
      />
    </div>
  );
}
