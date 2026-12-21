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
  Eye,
  GraduationCap,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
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
import { ApiClientError } from '@/lib/http';
import { courseSchema, type CourseFormValues } from '@/lib/validation';
import { coursesService, departmentsService } from '@/services/academic.service';
import { REGIME_LABELS, type Course, type Department } from '@/types/api';

const FILTER_ALL = '__all__';

function CourseFormDialog({
  open,
  onOpenChange,
  editing,
  departments,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Course | null;
  departments: Department[];
  onSaved: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CourseFormValues>({
    resolver: zodResolver(courseSchema),
    defaultValues: {
      code: '',
      name: '',
      department_id: departments[0]?.id ?? 0,
      duration_years: 4,
      is_active: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset({
      code: editing?.code ?? '',
      name: editing?.name ?? '',
      department_id: editing?.department_id ?? departments[0]?.id ?? 0,
      duration_years: editing?.duration_years ?? 4,
      is_active: editing ? editing.is_active : true,
    });
  }, [open, editing, departments, reset]);

  const onSubmit = async (values: CourseFormValues) => {
    setServerError(null);
    try {
      if (editing) {
        await coursesService.update(editing.id, values);
        toast.success('Curso actualizado com sucesso.');
      } else {
        await coursesService.create(values);
        toast.success('Curso criado com sucesso.');
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível guardar os dados do curso.');
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary" />
            {editing ? 'Editar Curso' : 'Novo Curso Académico'}
          </DialogTitle>
          <DialogDescription>
            Associe o curso ao respectivo departamento e defina a duração curricular.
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
              <Label htmlFor="course-code">Código</Label>
              <Input id="course-code" placeholder="EX: LEI" {...register('code')} />
              {errors.code && (
                <p className="text-xs text-destructive">{errors.code.message}</p>
              )}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="course-name">Designação do curso</Label>
              <Input
                id="course-name"
                placeholder="Ex: Licenciatura em Engenharia Informática"
                {...register('name')}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Departamento responsável</Label>
              <Controller
                control={control}
                name="department_id"
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : ''}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {departments.map((d) => (
                        <SelectItem key={d.id} value={String(d.id)}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.department_id && (
                <p className="text-xs text-destructive">{errors.department_id.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="course-duration">Duração (anos)</Label>
              <Input
                id="course-duration"
                type="number"
                min={1}
                max={7}
                {...register('duration_years', { valueAsNumber: true })}
              />
              {errors.duration_years && (
                <p className="text-xs text-destructive">{errors.duration_years.message}</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border border-border px-3 py-2.5">
            <div>
              <Label htmlFor="course-active" className="text-sm font-medium">
                Curso activo
              </Label>
              <p className="text-xs text-muted-foreground">
                Controla a disponibilidade do curso no planeamento lectivo.
              </p>
            </div>
            <Controller
              control={control}
              name="is_active"
              render={({ field }) => (
                <Switch
                  id="course-active"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              )}
            />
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
              {isSubmitting ? 'A guardar...' : editing ? 'Guardar alterações' : 'Criar curso'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CourseDetailDialog({
  courseId,
  onClose,
}: {
  courseId: number | null;
  onClose: () => void;
}) {
  const detailQuery = useQuery({
    queryKey: ['course-detail', courseId],
    queryFn: ({ signal }) => coursesService.get(courseId as number, signal),
    enabled: courseId !== null,
  });

  return (
    <Dialog open={courseId !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary" />
            {detailQuery.data ? `${detailQuery.data.code} · ${detailQuery.data.name}` : 'Ficha do Curso'}
          </DialogTitle>
          <DialogDescription>
            Direcção responsável, departamento e turmas registadas neste curso.
          </DialogDescription>
        </DialogHeader>

        {detailQuery.isLoading ? (
          <LoadingState rows={4} />
        ) : detailQuery.isError ? (
          <ErrorState
            message={
              detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Erro ao carregar detalhes do curso.'
            }
            onRetry={() => detailQuery.refetch()}
          />
        ) : detailQuery.data ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-border p-3">
                <p className="text-xs text-muted-foreground">Departamento</p>
                <p className="mt-1 text-sm font-medium">
                  {detailQuery.data.department?.name ?? '—'}
                </p>
              </div>
              <div className="rounded-md border border-border p-3">
                <p className="text-xs text-muted-foreground">Duração Curricular</p>
                <p className="mt-1 text-sm font-medium tabular-nums">
                  {detailQuery.data.duration_years} ano(s)
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <UserCheck className="h-3.5 w-3.5" />
                Director(es) de Curso Associados
              </h3>
              {!detailQuery.data.directors || detailQuery.data.directors.length === 0 ? (
                <p className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
                  Nenhum utilizador com perfil Director vinculado a este curso. Pode associar em Utilizadores.
                </p>
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {detailQuery.data.directors.map((dir) => (
                    <div key={dir.id} className="flex items-center justify-between px-3 py-2 text-sm">
                      <span className="font-medium">{dir.name}</span>
                      <span className="text-xs text-muted-foreground">{dir.email}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Layers className="h-3.5 w-3.5" />
                Turmas ({detailQuery.data.classes.length})
              </h3>
              {detailQuery.data.classes.length === 0 ? (
                <p className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
                  Sem turmas registadas para este curso.
                </p>
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {detailQuery.data.classes.map((cls) => (
                    <div key={cls.id} className="flex items-center justify-between px-3 py-2 text-sm">
                      <div>
                        <span className="font-mono text-xs font-semibold text-primary mr-2">
                          {cls.code}
                        </span>
                        <span className="tabular-nums">{cls.year}.º ano</span>
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {REGIME_LABELS[cls.regime]} · {cls.student_count} estudantes
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function CoursesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [depFilter, setDepFilter] = useState(FILTER_ALL);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Course | null>(null);

  const departmentsQuery = useQuery({
    queryKey: ['departments', 'all-options'],
    queryFn: ({ signal }) => departmentsService.list({ per_page: 100 }, signal),
  });

  const coursesQuery = useQuery({
    queryKey: ['courses', { search, depFilter, page }],
    queryFn: ({ signal }) =>
      coursesService.list(
        {
          search: search.trim() || undefined,
          department_id: depFilter === FILTER_ALL ? undefined : depFilter,
          page,
          per_page: 12,
        },
        signal
      ),
    placeholderData: keepPreviousData,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['courses'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const deleteMutation = useMutation({
    mutationFn: (id: number) => coursesService.remove(id),
    onSuccess: async () => {
      toast.success('Curso eliminado com sucesso.');
      setConfirmDelete(null);
      await invalidate();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Não foi possível eliminar o curso.');
    },
  });

  const departments = departmentsQuery.data?.data ?? [];
  const items = coursesQuery.data?.data ?? [];
  const meta = coursesQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Cursos Académicos
          </h1>
          <p className="text-sm text-muted-foreground">
            Catálogo de cursos, departamento responsável, direcção de curso e duração.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          disabled={departments.length === 0}
          className="gap-2 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Novo curso
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Catálogo de Cursos</CardTitle>
          <CardDescription>
            Consulte os cursos registados e respectivos directores responsáveis.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <DataTableToolbar
            searchValue={search}
            onSearchChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            searchPlaceholder="Pesquisar por código ou nome..."
            filters={
              <Select
                value={depFilter}
                onValueChange={(v) => {
                  setDepFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[220px]" aria-label="Filtrar por departamento">
                  <SelectValue placeholder="Departamento" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={FILTER_ALL}>Todos os departamentos</SelectItem>
                  {departments.map((d) => (
                    <SelectItem key={d.id} value={String(d.id)}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />

          {coursesQuery.isLoading ? (
            <LoadingState rows={5} />
          ) : coursesQuery.isError ? (
            <ErrorState
              message={
                coursesQuery.error instanceof Error
                  ? coursesQuery.error.message
                  : 'Não foi possível carregar os cursos.'
              }
              onRetry={() => coursesQuery.refetch()}
              isRetrying={coursesQuery.isFetching}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="Nenhum curso encontrado"
              description="Registe um novo curso ou ajuste os filtros."
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Código</TableHead>
                      <TableHead>Curso</TableHead>
                      <TableHead>Departamento</TableHead>
                      <TableHead>Director Responsável</TableHead>
                      <TableHead className="text-right">Duração</TableHead>
                      <TableHead className="text-right">Turmas</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Acções</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((course) => (
                      <TableRow key={course.id}>
                        <TableCell className="font-mono text-xs font-semibold text-primary">
                          {course.code}
                        </TableCell>
                        <TableCell className="font-medium text-foreground">
                          {course.name}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {course.department?.name ?? '—'}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {course.directors && course.directors.length > 0
                            ? course.directors.map((d) => d.name).join(', ')
                            : 'Por associar'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {course.duration_years} ano(s)
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {course.classes_count ?? 0}
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                            <span
                              className={`h-2 w-2 rounded-sm ${
                                course.is_active ? 'bg-emerald-600' : 'bg-amber-600'
                              }`}
                            />
                            {course.is_active ? 'Activo' : 'Inactivo'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Acções para ${course.name}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setDetailId(course.id)}>
                                <Eye className="mr-2 h-4 w-4" />
                                Consultar ficha
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditing(course);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                Editar
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setConfirmDelete(course)}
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

      <CourseFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        departments={departments}
        onSaved={invalidate}
      />

      <CourseDetailDialog courseId={detailId} onClose={() => setDetailId(null)} />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Eliminar curso?"
        description={`Pretende eliminar o curso «${confirmDelete?.name}»? Cursos com turmas ou publicações associadas não podem ser eliminados.`}
        confirmLabel="Eliminar"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}
      />
    </div>
  );
}
