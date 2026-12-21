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
  Building2,
  Eye,
  GraduationCap,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApiClientError } from '@/lib/http';
import { departmentSchema, type DepartmentFormValues } from '@/lib/validation';
import { departmentsService } from '@/services/academic.service';
import type { Department } from '@/types/api';

const FILTER_ALL = '__all__';

function DepartmentFormDialog({
  open,
  onOpenChange,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Department | null;
  onSaved: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DepartmentFormValues>({
    resolver: zodResolver(departmentSchema),
    defaultValues: { name: '', is_active: true },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset({
      name: editing?.name ?? '',
      is_active: editing ? editing.is_active : true,
    });
  }, [open, editing, reset]);

  const onSubmit = async (values: DepartmentFormValues) => {
    setServerError(null);
    try {
      if (editing) {
        await departmentsService.update(editing.id, values);
        toast.success('Departamento actualizado com sucesso.');
      } else {
        await departmentsService.create(values);
        toast.success('Departamento criado com sucesso.');
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível guardar o departamento.');
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            {editing ? 'Editar Departamento' : 'Novo Departamento'}
          </DialogTitle>
          <DialogDescription>
            Os departamentos agrupam cursos, docentes e disciplinas da faculdade.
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
            <Label htmlFor="dep-name">Nome do departamento</Label>
            <Input
              id="dep-name"
              placeholder="Ex: Departamento de Ciências Exactas e Tecnológicas"
              {...register('name')}
            />
            {errors.name && (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="flex items-center justify-between rounded-md border border-border px-3 py-2.5">
            <div>
              <Label htmlFor="dep-active" className="text-sm font-medium">
                Departamento activo
              </Label>
              <p className="text-xs text-muted-foreground">
                Departamentos desactivados ficam inactivos para novos registos.
              </p>
            </div>
            <Controller
              control={control}
              name="is_active"
              render={({ field }) => (
                <Switch
                  id="dep-active"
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
              {isSubmitting ? 'A guardar...' : editing ? 'Guardar alterações' : 'Criar departamento'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DepartmentDetailDialog({
  departmentId,
  onClose,
}: {
  departmentId: number | null;
  onClose: () => void;
}) {
  const detailQuery = useQuery({
    queryKey: ['department-detail', departmentId],
    queryFn: ({ signal }) => departmentsService.get(departmentId as number, signal),
    enabled: departmentId !== null,
  });

  return (
    <Dialog open={departmentId !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            {detailQuery.data?.name ?? 'Detalhes do Departamento'}
          </DialogTitle>
          <DialogDescription>
            Cursos, corpo docente e disciplinas vinculados ao departamento.
          </DialogDescription>
        </DialogHeader>

        {detailQuery.isLoading ? (
          <LoadingState rows={4} />
        ) : detailQuery.isError ? (
          <ErrorState
            message={
              detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Erro ao carregar os detalhes.'
            }
            onRetry={() => detailQuery.refetch()}
          />
        ) : detailQuery.data ? (
          <Tabs defaultValue="courses" className="space-y-4">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="courses" className="gap-1.5 text-xs">
                <GraduationCap className="h-3.5 w-3.5" />
                Cursos ({detailQuery.data.courses.length})
              </TabsTrigger>
              <TabsTrigger value="teachers" className="gap-1.5 text-xs">
                <UserCheck className="h-3.5 w-3.5" />
                Docentes ({detailQuery.data.teachers.length})
              </TabsTrigger>
              <TabsTrigger value="subjects" className="gap-1.5 text-xs">
                <BookOpen className="h-3.5 w-3.5" />
                Disciplinas ({detailQuery.data.subjects.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="courses">
              {detailQuery.data.courses.length === 0 ? (
                <EmptyState title="Sem cursos associados" />
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {detailQuery.data.courses.map((c) => (
                    <div key={c.id} className="flex items-center justify-between px-3 py-2 text-sm">
                      <div>
                        <span className="font-mono text-xs font-semibold text-primary mr-2">
                          {c.code}
                        </span>
                        <span className="font-medium">{c.name}</span>
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {c.duration_years} ano(s)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="teachers">
              {detailQuery.data.teachers.length === 0 ? (
                <EmptyState title="Sem docentes associados" />
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {detailQuery.data.teachers.map((t) => (
                    <div key={t.id} className="flex items-center justify-between px-3 py-2 text-sm">
                      <div>
                        <span className="font-mono text-xs font-semibold text-primary mr-2">
                          {t.code}
                        </span>
                        <span className="font-medium">{t.name}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {t.category || t.email || 'Docente'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="subjects">
              {detailQuery.data.subjects.length === 0 ? (
                <EmptyState title="Sem disciplinas associadas" />
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {detailQuery.data.subjects.map((s) => (
                    <div key={s.id} className="flex items-center justify-between px-3 py-2 text-sm">
                      <div>
                        <span className="font-mono text-xs font-semibold text-primary mr-2">
                          {s.code}
                        </span>
                        <span className="font-medium">{s.name}</span>
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {s.weekly_hours}h/sem · {s.required_room_type}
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

export function DepartmentsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(FILTER_ALL);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<Department | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Department | null>(null);

  const query = useQuery({
    queryKey: ['departments', { search, statusFilter, page }],
    queryFn: ({ signal }) =>
      departmentsService.list(
        {
          search: search.trim() || undefined,
          is_active: statusFilter === FILTER_ALL ? undefined : statusFilter,
          page,
          per_page: 12,
        },
        signal
      ),
    placeholderData: keepPreviousData,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['departments'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const toggleMutation = useMutation({
    mutationFn: (dep: Department) =>
      departmentsService.toggleActive(dep.id, !dep.is_active),
    onSuccess: async (_, dep) => {
      toast.success(
        dep.is_active
          ? 'Departamento desactivado com sucesso.'
          : 'Departamento activado com sucesso.'
      );
      setConfirmToggle(null);
      await invalidate();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Não foi possível alterar o estado.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => departmentsService.remove(id),
    onSuccess: async () => {
      toast.success('Departamento eliminado com sucesso.');
      setConfirmDelete(null);
      await invalidate();
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : 'Não foi possível eliminar o departamento.'
      );
    },
  });

  const items = query.data?.data ?? [];
  const meta = query.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Departamentos Académicos
          </h1>
          <p className="text-sm text-muted-foreground">
            Estrutura orgânica de departamentos, cursos e equipas docentes da UniLicungo.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          className="gap-2 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Novo departamento
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Registo de Departamentos</CardTitle>
          <CardDescription>
            Pesquise, consulte a composição académica ou altere o estado operacional.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <DataTableToolbar
            searchValue={search}
            onSearchChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            searchPlaceholder="Pesquisar departamento..."
            filters={
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[170px]" aria-label="Filtrar por estado">
                  <SelectValue placeholder="Estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={FILTER_ALL}>Todos os estados</SelectItem>
                  <SelectItem value="true">Apenas activos</SelectItem>
                  <SelectItem value="false">Desactivados</SelectItem>
                </SelectContent>
              </Select>
            }
          />

          {query.isLoading ? (
            <LoadingState rows={5} />
          ) : query.isError ? (
            <ErrorState
              message={
                query.error instanceof Error
                  ? query.error.message
                  : 'Não foi possível listar os departamentos.'
              }
              onRetry={() => query.refetch()}
              isRetrying={query.isFetching}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="Nenhum departamento encontrado"
              description="Crie o primeiro departamento ou ajuste os critérios de pesquisa."
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Departamento</TableHead>
                      <TableHead className="text-right">Cursos</TableHead>
                      <TableHead className="text-right">Docentes</TableHead>
                      <TableHead className="text-right">Disciplinas</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Acções</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((dep) => (
                      <TableRow key={dep.id}>
                        <TableCell className="font-medium text-foreground">
                          {dep.name}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {dep.courses_count ?? 0}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {dep.teachers_count ?? 0}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {dep.subjects_count ?? 0}
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                            <span
                              className={`h-2 w-2 rounded-sm ${
                                dep.is_active ? 'bg-emerald-600' : 'bg-amber-600'
                              }`}
                            />
                            {dep.is_active ? 'Activo' : 'Desactivado'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Acções para ${dep.name}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setDetailId(dep.id)}>
                                <Eye className="mr-2 h-4 w-4" />
                                Consultar associados
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditing(dep);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                Editar
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => setConfirmToggle(dep)}>
                                <Power className="mr-2 h-4 w-4" />
                                {dep.is_active ? 'Desactivar' : 'Activar'}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setConfirmDelete(dep)}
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

      <DepartmentFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        onSaved={invalidate}
      />

      <DepartmentDetailDialog
        departmentId={detailId}
        onClose={() => setDetailId(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        onOpenChange={(o) => !o && setConfirmToggle(null)}
        title={
          confirmToggle?.is_active
            ? 'Desactivar departamento?'
            : 'Activar departamento?'
        }
        description={
          confirmToggle?.is_active
            ? `O departamento «${confirmToggle.name}» ficará marcado como desactivado.`
            : `O departamento «${confirmToggle?.name}» voltará ao estado activo.`
        }
        confirmLabel={confirmToggle?.is_active ? 'Desactivar' : 'Activar'}
        isPending={toggleMutation.isPending}
        onConfirm={() => confirmToggle && toggleMutation.mutate(confirmToggle)}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Eliminar departamento?"
        description={`Tem a certeza de que pretende eliminar «${confirmDelete?.name}»? Departamentos com cursos, docentes ou disciplinas associadas não podem ser eliminados.`}
        confirmLabel="Eliminar"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}
      />
    </div>
  );
}
