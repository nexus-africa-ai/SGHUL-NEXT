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
  BookOpen,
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
  ROOM_TYPE_VALUES,
  subjectSchema,
  type SubjectFormValues,
} from '@/lib/validation';
import {
  coursesService,
  departmentsService,
  subjectsService,
} from '@/services/academic.service';
import type { Course, Department, Subject } from '@/types/api';

const FILTER_ALL = '__all__';
const SELECT_NONE = '__none__';

function SubjectFormDialog({
  open,
  onOpenChange,
  editing,
  departments,
  courses,
  lockedDepartmentId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Subject | null;
  departments: Department[];
  courses: Course[];
  lockedDepartmentId: number | null;
  onSaved: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SubjectFormValues>({
    resolver: zodResolver(subjectSchema),
    defaultValues: {
      code: '',
      name: '',
      department_id: lockedDepartmentId ?? departments[0]?.id ?? 0,
      course_id: null,
      weekly_hours: 4,
      required_room_type: 'Sala de aula',
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset({
      code: editing?.code ?? '',
      name: editing?.name ?? '',
      department_id: lockedDepartmentId ?? editing?.department_id ?? departments[0]?.id ?? 0,
      course_id: editing?.course_id ?? null,
      weekly_hours: editing?.weekly_hours ?? 4,
      required_room_type: editing?.required_room_type ?? 'Sala de aula',
    });
  }, [open, editing, lockedDepartmentId, departments, reset]);

  const onSubmit = async (values: SubjectFormValues) => {
    setServerError(null);
    const payload = {
      code: values.code,
      name: values.name,
      department_id: lockedDepartmentId ?? values.department_id,
      course_id: values.course_id ?? null,
      weekly_hours: values.weekly_hours,
      required_room_type: values.required_room_type,
    };
    try {
      if (editing) {
        await subjectsService.update(editing.id, payload);
        toast.success('Disciplina actualizada com sucesso.');
      } else {
        await subjectsService.create(payload);
        toast.success('Disciplina criada com sucesso.');
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível guardar a disciplina.');
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            {editing ? 'Editar Disciplina' : 'Nova Disciplina'}
          </DialogTitle>
          <DialogDescription>
            Defina a carga horária semanal padrão e a tipologia de sala exigida.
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
              <Label htmlFor="subj-code">Código</Label>
              <Input id="subj-code" placeholder="EX: PRG1" {...register('code')} />
              {errors.code && (
                <p className="text-xs text-destructive">{errors.code.message}</p>
              )}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="subj-name">Nome da disciplina</Label>
              <Input
                id="subj-name"
                placeholder="Ex: Algoritmos e Programação I"
                {...register('name')}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Departamento</Label>
              <Controller
                control={control}
                name="department_id"
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : ''}
                    onValueChange={(v) => field.onChange(Number(v))}
                    disabled={lockedDepartmentId !== null}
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
              <Label>Curso principal (opcional)</Label>
              <Controller
                control={control}
                name="course_id"
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : SELECT_NONE}
                    onValueChange={(v) =>
                      field.onChange(v === SELECT_NONE ? null : Number(v))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Partilhada / Geral" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SELECT_NONE}>Partilhada / Sem curso único</SelectItem>
                      {courses.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.code} · {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="subj-hours">Carga semanal (blocos)</Label>
              <Input
                id="subj-hours"
                type="number"
                min={1}
                max={20}
                {...register('weekly_hours', { valueAsNumber: true })}
              />
              {errors.weekly_hours && (
                <p className="text-xs text-destructive">{errors.weekly_hours.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Tipo de sala requerido</Label>
              <Controller
                control={control}
                name="required_room_type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROOM_TYPE_VALUES.map((rt) => (
                        <SelectItem key={rt} value={rt}>
                          {rt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.required_room_type && (
                <p className="text-xs text-destructive">
                  {errors.required_room_type.message}
                </p>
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
              {isSubmitting ? 'A guardar...' : editing ? 'Guardar alterações' : 'Criar disciplina'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SubjectsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isChefe = user?.role === 'chefe';
  const lockedDepartmentId = isChefe ? user.department_id : null;

  const [search, setSearch] = useState('');
  const [roomTypeFilter, setRoomTypeFilter] = useState(FILTER_ALL);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Subject | null>(null);

  const departmentsQuery = useQuery({
    queryKey: ['departments', 'subject-options'],
    queryFn: ({ signal }) => departmentsService.list({ per_page: 100 }, signal),
  });

  const coursesQuery = useQuery({
    queryKey: ['courses', 'subject-options'],
    queryFn: ({ signal }) => coursesService.list({ per_page: 100 }, signal),
  });

  const subjectsQuery = useQuery({
    queryKey: ['subjects', { search, roomTypeFilter, page }],
    queryFn: ({ signal }) =>
      subjectsService.list(
        {
          search: search.trim() || undefined,
          required_room_type: roomTypeFilter === FILTER_ALL ? undefined : roomTypeFilter,
          page,
          per_page: 12,
        },
        signal
      ),
    placeholderData: keepPreviousData,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['subjects'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const deleteMutation = useMutation({
    mutationFn: (id: number) => subjectsService.remove(id),
    onSuccess: async () => {
      toast.success('Disciplina eliminada com sucesso.');
      setConfirmDelete(null);
      await invalidate();
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : 'Não foi possível eliminar a disciplina.'
      );
    },
  });

  const departments = departmentsQuery.data?.data ?? [];
  const courses = coursesQuery.data?.data ?? [];
  const items = subjectsQuery.data?.data ?? [];
  const meta = subjectsQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Disciplinas e Unidades Curriculares
          </h1>
          <p className="text-sm text-muted-foreground">
            Catálogo de disciplinas com carga semanal e requisito de infraestrutura.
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
          Nova disciplina
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Registo de Disciplinas</CardTitle>
          <CardDescription>
            {isChefe
              ? 'Unidades curriculares pertencentes ao seu departamento.'
              : 'Gerir disciplinas por departamento, curso e tipo de sala.'}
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
                value={roomTypeFilter}
                onValueChange={(v) => {
                  setRoomTypeFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[190px]" aria-label="Filtrar por tipo de sala">
                  <SelectValue placeholder="Tipo de sala" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={FILTER_ALL}>Todos os tipos</SelectItem>
                  {ROOM_TYPE_VALUES.map((rt) => (
                    <SelectItem key={rt} value={rt}>
                      {rt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />

          {subjectsQuery.isLoading ? (
            <LoadingState rows={5} />
          ) : subjectsQuery.isError ? (
            <ErrorState
              message={
                subjectsQuery.error instanceof Error
                  ? subjectsQuery.error.message
                  : 'Não foi possível carregar as disciplinas.'
              }
              onRetry={() => subjectsQuery.refetch()}
              isRetrying={subjectsQuery.isFetching}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="Nenhuma disciplina encontrada"
              description="Registe uma nova disciplina ou ajuste os filtros."
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Código</TableHead>
                      <TableHead>Disciplina</TableHead>
                      <TableHead>Departamento / Curso</TableHead>
                      <TableHead>Tipo de Sala</TableHead>
                      <TableHead className="text-right">Carga Semanal</TableHead>
                      <TableHead className="text-right">Acções</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((subj) => (
                      <TableRow key={subj.id}>
                        <TableCell className="font-mono text-xs font-semibold text-primary">
                          {subj.code}
                        </TableCell>
                        <TableCell className="font-medium text-foreground">
                          {subj.name}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <div>{subj.department?.name ?? '—'}</div>
                          {subj.course && (
                            <div className="text-[11px] text-primary">
                              {subj.course.code} · {subj.course.name}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          <span className="inline-flex items-center rounded border border-border bg-muted/40 px-2 py-0.5 text-xs font-medium">
                            {subj.required_room_type}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {subj.weekly_hours} bloco(s)
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Acções para ${subj.name}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditing(subj);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                Editar
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setConfirmDelete(subj)}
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

      <SubjectFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        departments={departments}
        courses={courses}
        lockedDepartmentId={lockedDepartmentId}
        onSaved={invalidate}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Eliminar disciplina?"
        description={`Pretende eliminar a disciplina «${confirmDelete?.name}»? Disciplinas já atribuídas a turmas não podem ser eliminadas.`}
        confirmLabel="Eliminar"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}
      />
    </div>
  );
}
