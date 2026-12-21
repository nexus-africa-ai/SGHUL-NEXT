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
  CalendarClock,
  CalendarDays,
  Eye,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { ApiClientError } from '@/lib/http';
import { teacherSchema, type TeacherFormValues } from '@/lib/validation';
import { departmentsService, teachersService } from '@/services/academic.service';
import { DAYS_OF_WEEK, REGIME_LABELS, type Department, type Teacher } from '@/types/api';

const FILTER_ALL = '__all__';

function TeacherFormDialog({
  open,
  onOpenChange,
  editing,
  departments,
  lockedDepartmentId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Teacher | null;
  departments: Department[];
  lockedDepartmentId: number | null;
  onSaved: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const defaultDepId = lockedDepartmentId ?? departments[0]?.id ?? 0;

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TeacherFormValues>({
    resolver: zodResolver(teacherSchema),
    defaultValues: {
      code: '',
      name: '',
      phone: '',
      email: '',
      category: '',
      department_id: defaultDepId,
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset({
      code: editing?.code ?? '',
      name: editing?.name ?? '',
      phone: editing?.phone ?? '',
      email: editing?.email ?? '',
      category: editing?.category ?? '',
      department_id: lockedDepartmentId ?? editing?.department_id ?? departments[0]?.id ?? 0,
    });
  }, [open, editing, lockedDepartmentId, departments, reset]);

  const onSubmit = async (values: TeacherFormValues) => {
    setServerError(null);
    const payload = {
      code: values.code,
      name: values.name,
      phone: values.phone?.trim() || null,
      email: values.email?.trim() || null,
      category: values.category?.trim() || null,
      department_id: lockedDepartmentId ?? values.department_id,
    };
    try {
      if (editing) {
        await teachersService.update(editing.id, payload);
        toast.success('Ficha do docente actualizada com sucesso.');
      } else {
        await teachersService.create(payload);
        toast.success('Docente registado com sucesso.');
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível guardar os dados do docente.');
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-primary" />
            {editing ? 'Editar Docente' : 'Registar Docente'}
          </DialogTitle>
          <DialogDescription>
            Dados académicos e contactos institucionais do docente.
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
              <Label htmlFor="teacher-code">Código</Label>
              <Input id="teacher-code" placeholder="EX: DOC01" {...register('code')} />
              {errors.code && (
                <p className="text-xs text-destructive">{errors.code.message}</p>
              )}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="teacher-name">Nome completo</Label>
              <Input id="teacher-name" placeholder="Nome do docente" {...register('name')} />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="teacher-email">E-mail</Label>
              <Input
                id="teacher-email"
                type="email"
                placeholder="docente@unilicungo.ac.mz"
                {...register('email')}
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="teacher-phone">Telefone</Label>
              <Input id="teacher-phone" placeholder="+258 84..." {...register('phone')} />
              {errors.phone && (
                <p className="text-xs text-destructive">{errors.phone.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="teacher-category">Categoria profissional</Label>
              <Input
                id="teacher-category"
                placeholder="Ex: Assistente / Regente"
                {...register('category')}
              />
            </div>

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
              {isSubmitting ? 'A guardar...' : editing ? 'Guardar alterações' : 'Registar docente'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TeacherDetailDialog({
  teacherId,
  onClose,
}: {
  teacherId: number | null;
  onClose: () => void;
}) {
  const detailQuery = useQuery({
    queryKey: ['teacher-detail', teacherId],
    queryFn: ({ signal }) => teachersService.get(teacherId as number, signal),
    enabled: teacherId !== null,
  });

  return (
    <Dialog open={teacherId !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-primary" />
            {detailQuery.data ? `${detailQuery.data.code} · ${detailQuery.data.name}` : 'Ficha do Docente'}
          </DialogTitle>
          <DialogDescription>
            Disciplinas atribuídas, horário alocado e restrições de disponibilidade.
          </DialogDescription>
        </DialogHeader>

        {detailQuery.isLoading ? (
          <LoadingState rows={4} />
        ) : detailQuery.isError ? (
          <ErrorState
            message={
              detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Erro ao carregar a ficha do docente.'
            }
            onRetry={() => detailQuery.refetch()}
          />
        ) : detailQuery.data ? (
          <Tabs defaultValue="assignments" className="space-y-4">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="assignments" className="gap-1.5 text-xs">
                <BookOpen className="h-3.5 w-3.5" />
                Disciplinas ({detailQuery.data.assignments.length})
              </TabsTrigger>
              <TabsTrigger value="schedules" className="gap-1.5 text-xs">
                <CalendarDays className="h-3.5 w-3.5" />
                Horários ({detailQuery.data.schedules.length})
              </TabsTrigger>
              <TabsTrigger value="unavailability" className="gap-1.5 text-xs">
                <CalendarClock className="h-3.5 w-3.5" />
                Indisponível ({detailQuery.data.unavailable_periods.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="assignments">
              {detailQuery.data.assignments.length === 0 ? (
                <EmptyState title="Sem disciplinas atribuídas" />
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {detailQuery.data.assignments.map((a) => (
                    <div key={a.id} className="flex items-center justify-between px-3 py-2 text-sm">
                      <div>
                        <p className="font-medium">
                          {a.subject?.code} · {a.subject?.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Turma {a.academic_class?.code} ({a.academic_class?.course?.name}) ·{' '}
                          {a.semester?.name}
                        </p>
                      </div>
                      <span className="text-xs font-medium tabular-nums">
                        {a.weekly_lessons} aula(s)/sem
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="schedules">
              {detailQuery.data.schedules.length === 0 ? (
                <EmptyState title="Sem aulas alocadas no horário" />
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {detailQuery.data.schedules.map((s) => (
                    <div key={s.id} className="flex items-center justify-between px-3 py-2 text-sm">
                      <div>
                        <p className="font-medium">
                          {s.assignment?.subject?.name ?? 'Aula'} · Turma {s.academic_class?.code}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {s.period ? DAYS_OF_WEEK[s.period.day_of_week] : '—'}{' '}
                          {s.period?.start_time?.slice(0, 5)}–{s.period?.end_time?.slice(0, 5)} · Sala{' '}
                          {s.room?.code}
                        </p>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {s.semester?.name}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="unavailability">
              {detailQuery.data.unavailable_periods.length === 0 ? (
                <EmptyState title="Sem indisponibilidades declaradas" />
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {detailQuery.data.unavailable_periods.map((p) => (
                    <div key={p.id} className="flex items-center justify-between px-3 py-2 text-sm">
                      <div>
                        <p className="font-medium">
                          {DAYS_OF_WEEK[p.day_of_week]} · {p.start_time.slice(0, 5)}–
                          {p.end_time.slice(0, 5)}
                        </p>
                        {p.pivot?.reason && (
                          <p className="text-xs text-muted-foreground">{p.pivot.reason}</p>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {REGIME_LABELS[p.regime]}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function TeachersPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isChefe = user?.role === 'chefe';
  const lockedDepartmentId = isChefe ? user.department_id : null;

  const [search, setSearch] = useState('');
  const [depFilter, setDepFilter] = useState(FILTER_ALL);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Teacher | null>(null);

  const departmentsQuery = useQuery({
    queryKey: ['departments', 'teacher-options'],
    queryFn: ({ signal }) => departmentsService.list({ per_page: 100 }, signal),
  });

  const teachersQuery = useQuery({
    queryKey: ['teachers', { search, depFilter, page }],
    queryFn: ({ signal }) =>
      teachersService.list(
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
    await queryClient.invalidateQueries({ queryKey: ['teachers'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const deleteMutation = useMutation({
    mutationFn: (id: number) => teachersService.remove(id),
    onSuccess: async () => {
      toast.success('Docente eliminado com sucesso.');
      setConfirmDelete(null);
      await invalidate();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Não foi possível eliminar o docente.');
    },
  });

  const departments = departmentsQuery.data?.data ?? [];
  const items = teachersQuery.data?.data ?? [];
  const meta = teachersQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Corpo Docente
          </h1>
          <p className="text-sm text-muted-foreground">
            {isChefe
              ? 'Docentes vinculados ao seu departamento académico.'
              : 'Gestão global de docentes, departamentos, disciplinas e horários.'}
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
          Novo docente
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Registo de Docentes</CardTitle>
          <CardDescription>
            Consulte as disciplinas atribuídas, horários e períodos indisponíveis de cada docente.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <DataTableToolbar
            searchValue={search}
            onSearchChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            searchPlaceholder="Pesquisar por código, nome ou e-mail..."
            filters={
              !isChefe ? (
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
              ) : undefined
            }
          />

          {teachersQuery.isLoading ? (
            <LoadingState rows={5} />
          ) : teachersQuery.isError ? (
            <ErrorState
              message={
                teachersQuery.error instanceof Error
                  ? teachersQuery.error.message
                  : 'Não foi possível carregar os docentes.'
              }
              onRetry={() => teachersQuery.refetch()}
              isRetrying={teachersQuery.isFetching}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="Nenhum docente encontrado"
              description="Registe um docente ou ajuste os filtros."
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Código</TableHead>
                      <TableHead>Docente</TableHead>
                      <TableHead>Departamento</TableHead>
                      <TableHead>Contactos</TableHead>
                      <TableHead className="text-right">Disciplinas</TableHead>
                      <TableHead className="text-right">Aulas</TableHead>
                      <TableHead className="text-right">Acções</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((teacher) => (
                      <TableRow key={teacher.id}>
                        <TableCell className="font-mono text-xs font-semibold text-primary">
                          {teacher.code}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">{teacher.name}</div>
                          {teacher.category && (
                            <div className="text-xs text-muted-foreground">{teacher.category}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {teacher.department?.name ?? '—'}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <div>{teacher.email || 'Sem e-mail'}</div>
                          {teacher.phone && <div className="tabular-nums">{teacher.phone}</div>}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {teacher.assignments_count ?? 0}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {teacher.schedules_count ?? 0}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Acções para ${teacher.name}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setDetailId(teacher.id)}>
                                <Eye className="mr-2 h-4 w-4" />
                                Consultar ficha e horários
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditing(teacher);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                Editar
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setConfirmDelete(teacher)}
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

      <TeacherFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        departments={departments}
        lockedDepartmentId={lockedDepartmentId}
        onSaved={invalidate}
      />

      <TeacherDetailDialog teacherId={detailId} onClose={() => setDetailId(null)} />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Eliminar docente?"
        description={`Pretende eliminar o docente «${confirmDelete?.name}»? Docentes com atribuições ou aulas no horário não podem ser eliminados.`}
        confirmLabel="Eliminar"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}
      />
    </div>
  );
}
