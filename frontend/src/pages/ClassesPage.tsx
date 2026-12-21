import { useEffect, useState } from 'react';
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
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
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
  REGIME_VALUES,
  academicClassSchema,
  type AcademicClassFormValues,
} from '@/lib/validation';
import { classesService, coursesService } from '@/services/academic.service';
import { REGIME_LABELS, type AcademicClass, type Course } from '@/types/api';

const FILTER_ALL = '__all__';

function ClassFormDialog({
  open,
  onOpenChange,
  editing,
  courses,
  lockedCourseId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: AcademicClass | null;
  courses: Course[];
  lockedCourseId: number | null;
  onSaved: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AcademicClassFormValues>({
    resolver: zodResolver(academicClassSchema),
    defaultValues: {
      code: '',
      course_id: lockedCourseId ?? courses[0]?.id ?? 0,
      year: 1,
      regime: 'laboral',
      student_count: 35,
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset({
      code: editing?.code ?? '',
      course_id: lockedCourseId ?? editing?.course_id ?? courses[0]?.id ?? 0,
      year: editing?.year ?? 1,
      regime: editing?.regime ?? 'laboral',
      student_count: editing?.student_count ?? 35,
    });
  }, [open, editing, lockedCourseId, courses, reset]);

  const selectedCourseId = watch('course_id');
  const selectedCourse = courses.find((c) => c.id === selectedCourseId);
  const maxYear = selectedCourse?.duration_years ?? 7;

  const onSubmit = async (values: AcademicClassFormValues) => {
    setServerError(null);
    if (selectedCourse && values.year > selectedCourse.duration_years) {
      setServerError(
        `O ano curricular (${values.year}.º) excede a duração do curso (${selectedCourse.duration_years} ano(s)).`
      );
      return;
    }

    const payload = {
      ...values,
      course_id: lockedCourseId ?? values.course_id,
    };

    try {
      if (editing) {
        await classesService.update(editing.id, payload);
        toast.success('Turma actualizada com sucesso.');
      } else {
        await classesService.create(payload);
        toast.success('Turma criada com sucesso.');
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível guardar os dados da turma.');
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            {editing ? 'Editar Turma' : 'Nova Turma'}
          </DialogTitle>
          <DialogDescription>
            Defina o curso, ano curricular, regime e número previsto de estudantes.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError && (
            <div className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="cls-code">Código da turma</Label>
              <Input id="cls-code" placeholder="EX: LEI1L" {...register('code')} />
              {errors.code && (
                <p className="text-xs text-destructive">{errors.code.message}</p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label>Curso</Label>
              <Controller
                control={control}
                name="course_id"
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : ''}
                    onValueChange={(v) => field.onChange(Number(v))}
                    disabled={lockedCourseId !== null}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {courses.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.code} · {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.course_id && (
                <p className="text-xs text-destructive">{errors.course_id.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="cls-year">Ano (1–{maxYear})</Label>
              <Input
                id="cls-year"
                type="number"
                min={1}
                max={maxYear}
                {...register('year', { valueAsNumber: true })}
              />
              {errors.year && (
                <p className="text-xs text-destructive">{errors.year.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Regime</Label>
              <Controller
                control={control}
                name="regime"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {REGIME_VALUES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {REGIME_LABELS[r]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cls-students">Estudantes</Label>
              <Input
                id="cls-students"
                type="number"
                min={0}
                max={500}
                {...register('student_count', { valueAsNumber: true })}
              />
              {errors.student_count && (
                <p className="text-xs text-destructive">{errors.student_count.message}</p>
              )}
            </div>
          </div>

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
              {isSubmitting ? 'A guardar...' : editing ? 'Guardar alterações' : 'Criar turma'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ClassesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isDirector = user?.role === 'director';
  const lockedCourseId = isDirector ? user.course_id : null;

  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState(FILTER_ALL);
  const [regimeFilter, setRegimeFilter] = useState(FILTER_ALL);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AcademicClass | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AcademicClass | null>(null);

  const coursesQuery = useQuery({
    queryKey: ['courses', 'class-options'],
    queryFn: ({ signal }) => coursesService.list({ per_page: 100 }, signal),
  });

  const classesQuery = useQuery({
    queryKey: ['classes', { search, courseFilter, regimeFilter, page }],
    queryFn: ({ signal }) =>
      classesService.list(
        {
          search: search.trim() || undefined,
          course_id: courseFilter === FILTER_ALL ? undefined : courseFilter,
          regime: regimeFilter === FILTER_ALL ? undefined : regimeFilter,
          page,
          per_page: 12,
        },
        signal
      ),
    placeholderData: keepPreviousData,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['classes'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const deleteMutation = useMutation({
    mutationFn: (id: number) => classesService.remove(id),
    onSuccess: async () => {
      toast.success('Turma eliminada com sucesso.');
      setConfirmDelete(null);
      await invalidate();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Não foi possível eliminar a turma.');
    },
  });

  const courses = coursesQuery.data?.data ?? [];
  const items = classesQuery.data?.data ?? [];
  const meta = classesQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Turmas e Regimes
          </h1>
          <p className="text-sm text-muted-foreground">
            {isDirector
              ? 'Turmas do curso sob a sua direcção académica.'
              : 'Gestão de turmas por curso, ano curricular, regime e lotação.'}
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          disabled={courses.length === 0}
          className="gap-2 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Nova turma
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Registo de Turmas</CardTitle>
          <CardDescription>
            Pesquise por código ou filtre por curso e regime de funcionamento.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <DataTableToolbar
            searchValue={search}
            onSearchChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            searchPlaceholder="Pesquisar código da turma..."
            filters={
              <div className="flex flex-wrap gap-2">
                {!isDirector && (
                  <Select
                    value={courseFilter}
                    onValueChange={(v) => {
                      setCourseFilter(v);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger className="w-[210px]" aria-label="Filtrar por curso">
                      <SelectValue placeholder="Curso" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={FILTER_ALL}>Todos os cursos</SelectItem>
                      {courses.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.code} · {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                <Select
                  value={regimeFilter}
                  onValueChange={(v) => {
                    setRegimeFilter(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-[170px]" aria-label="Filtrar por regime">
                    <SelectValue placeholder="Regime" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={FILTER_ALL}>Todos os regimes</SelectItem>
                    <SelectItem value="laboral">Laboral</SelectItem>
                    <SelectItem value="pos-laboral">Pós-laboral</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            }
          />

          {classesQuery.isLoading ? (
            <LoadingState rows={5} />
          ) : classesQuery.isError ? (
            <ErrorState
              message={
                classesQuery.error instanceof Error
                  ? classesQuery.error.message
                  : 'Não foi possível carregar as turmas.'
              }
              onRetry={() => classesQuery.refetch()}
              isRetrying={classesQuery.isFetching}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="Nenhuma turma encontrada"
              description="Crie uma nova turma ou ajuste os filtros."
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Turma</TableHead>
                      <TableHead>Curso</TableHead>
                      <TableHead>Ano</TableHead>
                      <TableHead>Regime</TableHead>
                      <TableHead className="text-right">Estudantes</TableHead>
                      <TableHead className="text-right">Disciplinas</TableHead>
                      <TableHead className="text-right">Acções</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((cls) => (
                      <TableRow key={cls.id}>
                        <TableCell className="font-mono text-xs font-semibold text-primary">
                          {cls.code}
                        </TableCell>
                        <TableCell className="font-medium text-foreground">
                          {cls.course?.name ?? '—'}
                        </TableCell>
                        <TableCell className="tabular-nums">{cls.year}.º ano</TableCell>
                        <TableCell>
                          <span className="inline-flex items-center rounded border border-border bg-muted/40 px-2 py-0.5 text-xs font-medium">
                            {REGIME_LABELS[cls.regime]}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {cls.student_count}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {cls.assignments_count ?? 0}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Acções para ${cls.code}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditing(cls);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                Editar
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setConfirmDelete(cls)}
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Eliminar
                              </DropdownMenuItem>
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

      <ClassFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        courses={courses}
        lockedCourseId={lockedCourseId}
        onSaved={invalidate}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Eliminar turma?"
        description={`Pretende eliminar a turma «${confirmDelete?.code}»? Turmas com atribuições ou horários associados não podem ser eliminadas.`}
        confirmLabel="Eliminar"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}
      />
    </div>
  );
}
