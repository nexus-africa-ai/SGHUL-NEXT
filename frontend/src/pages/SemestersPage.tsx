import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { DataTableToolbar } from '@/components/shared/DataTableControls';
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
import { semesterSchema, type SemesterFormValues } from '@/lib/validation';
import { semestersService } from '@/services/academic.service';
import type { Semester } from '@/types/api';

function SemesterFormDialog({
  open,
  onOpenChange,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Semester | null;
  onSaved: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SemesterFormValues>({
    resolver: zodResolver(semesterSchema),
    defaultValues: {
      name: '',
      academic_year: String(new Date().getFullYear()),
      start_date: '',
      end_date: '',
      is_active: false,
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset({
      name: editing?.name ?? '',
      academic_year: editing?.academic_year ?? String(new Date().getFullYear()),
      start_date: editing?.start_date ?? '',
      end_date: editing?.end_date ?? '',
      is_active: editing?.is_active ?? false,
    });
  }, [open, editing, reset]);

  const onSubmit = async (values: SemesterFormValues) => {
    setServerError(null);
    const payload = {
      name: values.name,
      academic_year: values.academic_year?.trim() || null,
      start_date: values.start_date?.trim() || null,
      end_date: values.end_date?.trim() || null,
      is_active: values.is_active,
    };
    try {
      if (editing) {
        await semestersService.update(editing.id, payload);
        toast.success('Semestre actualizado com sucesso.');
      } else {
        await semestersService.create(payload);
        toast.success('Semestre criado com sucesso.');
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível guardar os dados do semestre.');
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarRange className="h-5 w-5 text-primary" />
            {editing ? 'Editar Semestre' : 'Novo Semestre Lectivo'}
          </DialogTitle>
          <DialogDescription>
            Defina a designação, o ano lectivo e as datas de funcionamento.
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
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="sem-name">Designação do semestre</Label>
              <Input
                id="sem-name"
                placeholder="Ex: 2027 - 1.º Semestre"
                {...register('name')}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sem-year">Ano lectivo</Label>
              <Input id="sem-year" placeholder="2027" {...register('academic_year')} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sem-start">Data de início</Label>
              <Input id="sem-start" type="date" {...register('start_date')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sem-end">Data de fim</Label>
              <Input id="sem-end" type="date" {...register('end_date')} />
              {errors.end_date && (
                <p className="text-xs text-destructive">{errors.end_date.message}</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border border-border px-3 py-2.5">
            <div>
              <Label htmlFor="sem-active" className="text-sm font-medium">
                Definir como semestre activo
              </Label>
              <p className="text-xs text-muted-foreground">
                Apenas um semestre pode estar activo simultaneamente no sistema.
              </p>
            </div>
            <Controller
              control={control}
              name="is_active"
              render={({ field }) => (
                <Switch
                  id="sem-active"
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
              {isSubmitting ? 'A guardar...' : editing ? 'Guardar alterações' : 'Criar semestre'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SemestersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Semester | null>(null);
  const [confirmActivate, setConfirmActivate] = useState<Semester | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Semester | null>(null);

  const semestersQuery = useQuery({
    queryKey: ['semesters', { search }],
    queryFn: ({ signal }) =>
      semestersService.list({ search: search.trim() || undefined }, signal),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['semesters'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const activateMutation = useMutation({
    mutationFn: (id: number) => semestersService.activate(id),
    onSuccess: async (sem) => {
      toast.success(`Semestre «${sem.name}» activado com sucesso.`);
      setConfirmActivate(null);
      await invalidate();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Não foi possível activar o semestre.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => semestersService.remove(id),
    onSuccess: async () => {
      toast.success('Semestre eliminado com sucesso.');
      setConfirmDelete(null);
      await invalidate();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Não foi possível eliminar o semestre.');
    },
  });

  const items = semestersQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Semestres Lectivos
          </h1>
          <p className="text-sm text-muted-foreground">
            Calendário académico semestral e selecção do período lectivo activo.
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
          Novo semestre
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Registo de Semestres</CardTitle>
          <CardDescription>
            Active o semestre em curso para orientar atribuições, geração e dashboards.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <DataTableToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Pesquisar por designação ou ano..."
          />

          {semestersQuery.isLoading ? (
            <LoadingState rows={4} />
          ) : semestersQuery.isError ? (
            <ErrorState
              message={
                semestersQuery.error instanceof Error
                  ? semestersQuery.error.message
                  : 'Não foi possível carregar os semestres.'
              }
              onRetry={() => semestersQuery.refetch()}
              isRetrying={semestersQuery.isFetching}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="Nenhum semestre encontrado"
              description="Crie o primeiro semestre lectivo."
            />
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Semestre</TableHead>
                    <TableHead>Ano Lectivo</TableHead>
                    <TableHead>Período</TableHead>
                    <TableHead className="text-right">Atribuições</TableHead>
                    <TableHead className="text-right">Aulas</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Acções</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((sem) => (
                    <TableRow key={sem.id}>
                      <TableCell className="font-medium text-foreground">
                        {sem.name}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs text-muted-foreground">
                        {sem.academic_year || '—'}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs text-muted-foreground">
                        {sem.start_date && sem.end_date
                          ? `${sem.start_date} → ${sem.end_date}`
                          : 'Datas por definir'}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {sem.assignments_count ?? 0}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {sem.schedules_count ?? 0}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                          <span
                            className={`h-2 w-2 rounded-sm ${
                              sem.is_active ? 'bg-emerald-600' : 'bg-muted-foreground/40'
                            }`}
                          />
                          {sem.is_active ? 'Activo' : 'Inactivo'}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Acções para ${sem.name}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {!sem.is_active && (
                              <DropdownMenuItem onClick={() => setConfirmActivate(sem)}>
                                <CheckCircle2 className="mr-2 h-4 w-4 text-emerald-600" />
                                Definir como activo
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              onClick={() => {
                                setEditing(sem);
                                setFormOpen(true);
                              }}
                            >
                              <Pencil className="mr-2 h-4 w-4" />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setConfirmDelete(sem)}
                              disabled={sem.is_active}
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
          )}
        </CardContent>
      </Card>

      <SemesterFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        onSaved={invalidate}
      />

      <ConfirmDialog
        open={Boolean(confirmActivate)}
        onOpenChange={(o) => !o && setConfirmActivate(null)}
        title="Activar semestre lectivo?"
        description={`O semestre «${confirmActivate?.name}» passará a ser o único semestre activo do sistema.`}
        confirmLabel="Activar semestre"
        isPending={activateMutation.isPending}
        onConfirm={() => confirmActivate && activateMutation.mutate(confirmActivate.id)}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Eliminar semestre?"
        description={`Pretende eliminar o semestre «${confirmDelete?.name}»? Semestres activos ou com dados associados não podem ser eliminados.`}
        confirmLabel="Eliminar"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}
      />
    </div>
  );
}
