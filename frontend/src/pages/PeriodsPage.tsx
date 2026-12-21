import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Clock,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApiClientError } from '@/lib/http';
import {
  REGIME_VALUES,
  periodSchema,
  type PeriodFormValues,
} from '@/lib/validation';
import { periodsService } from '@/services/academic.service';
import { DAYS_OF_WEEK, REGIME_LABELS, type Period, type Regime } from '@/types/api';

function PeriodFormDialog({
  open,
  onOpenChange,
  editing,
  defaultRegime,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Period | null;
  defaultRegime: Regime;
  onSaved: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PeriodFormValues>({
    resolver: zodResolver(periodSchema),
    defaultValues: {
      day_of_week: 0,
      start_time: '07:00',
      end_time: '08:30',
      regime: defaultRegime,
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset({
      day_of_week: editing?.day_of_week ?? 0,
      start_time: editing ? editing.start_time.slice(0, 5) : defaultRegime === 'laboral' ? '07:00' : '17:00',
      end_time: editing ? editing.end_time.slice(0, 5) : defaultRegime === 'laboral' ? '08:30' : '18:30',
      regime: editing?.regime ?? defaultRegime,
    });
  }, [open, editing, defaultRegime, reset]);

  const onSubmit = async (values: PeriodFormValues) => {
    setServerError(null);
    try {
      if (editing) {
        await periodsService.update(editing.id, values);
        toast.success('Período horário actualizado com sucesso.');
      } else {
        await periodsService.create(values);
        toast.success('Período horário criado com sucesso.');
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível guardar o período horário.');
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            {editing ? 'Editar Período Horário' : 'Novo Período Horário'}
          </DialogTitle>
          <DialogDescription>
            O sistema impede sobreposições no mesmo dia e valida a duração mínima lectiva.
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
              <Label>Dia da semana</Label>
              <Controller
                control={control}
                name="day_of_week"
                render={({ field }) => (
                  <Select
                    value={String(field.value)}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DAYS_OF_WEEK.map((day, idx) => (
                        <SelectItem key={idx} value={String(idx)}>
                          {day}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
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
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="per-start">Hora de início</Label>
              <Input id="per-start" type="time" {...register('start_time')} />
              {errors.start_time && (
                <p className="text-xs text-destructive">{errors.start_time.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="per-end">Hora de fim</Label>
              <Input id="per-end" type="time" {...register('end_time')} />
              {errors.end_time && (
                <p className="text-xs text-destructive">{errors.end_time.message}</p>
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
              {isSubmitting ? 'A guardar...' : editing ? 'Guardar alterações' : 'Criar período'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PeriodsPage() {
  const queryClient = useQueryClient();
  const [regimeTab, setRegimeTab] = useState<'all' | Regime>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Period | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Period | null>(null);

  const periodsQuery = useQuery({
    queryKey: ['periods', { regimeTab }],
    queryFn: ({ signal }) =>
      periodsService.list(
        { regime: regimeTab === 'all' ? undefined : regimeTab },
        signal
      ),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['periods'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const deleteMutation = useMutation({
    mutationFn: (id: number) => periodsService.remove(id),
    onSuccess: async () => {
      toast.success('Período horário eliminado com sucesso.');
      setConfirmDelete(null);
      await invalidate();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Não foi possível eliminar o período.');
    },
  });

  const items = periodsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Períodos Horários
          </h1>
          <p className="text-sm text-muted-foreground">
            Blocos semanais lectivos para os regimes laboral e pós-laboral sem sobreposição.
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
          Novo período
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Grelha de Blocos Lectivos</CardTitle>
              <CardDescription>
                Laboral inicia antes das 18:00; Pós-laboral inicia a partir das 16:00.
              </CardDescription>
            </div>
            <Tabs
              value={regimeTab}
              onValueChange={(v) => setRegimeTab(v as 'all' | Regime)}
            >
              <TabsList>
                <TabsTrigger value="all">Todos</TabsTrigger>
                <TabsTrigger value="laboral">Laboral</TabsTrigger>
                <TabsTrigger value="pos-laboral">Pós-laboral</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent>
          {periodsQuery.isLoading ? (
            <LoadingState rows={5} />
          ) : periodsQuery.isError ? (
            <ErrorState
              message={
                periodsQuery.error instanceof Error
                  ? periodsQuery.error.message
                  : 'Não foi possível carregar os períodos horários.'
              }
              onRetry={() => periodsQuery.refetch()}
              isRetrying={periodsQuery.isFetching}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="Nenhum período horário configurado"
              description="Crie os blocos horários de Segunda-feira a Sábado."
            />
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dia da Semana</TableHead>
                    <TableHead>Início</TableHead>
                    <TableHead>Fim</TableHead>
                    <TableHead>Regime</TableHead>
                    <TableHead className="text-right">Aulas Alocadas</TableHead>
                    <TableHead className="text-right">Acções</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((period) => (
                    <TableRow key={period.id}>
                      <TableCell className="font-medium text-foreground">
                        {DAYS_OF_WEEK[period.day_of_week] ?? `Dia ${period.day_of_week}`}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {period.start_time.slice(0, 5)}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {period.end_time.slice(0, 5)}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center rounded border border-border bg-muted/40 px-2 py-0.5 text-xs font-medium">
                          {REGIME_LABELS[period.regime]}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {period.schedules_count ?? 0}
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Acções para ${DAYS_OF_WEEK[period.day_of_week]} ${period.start_time.slice(0, 5)}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => {
                                setEditing(period);
                                setFormOpen(true);
                              }}
                            >
                              <Pencil className="mr-2 h-4 w-4" />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setConfirmDelete(period)}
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

      <PeriodFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        defaultRegime={regimeTab === 'pos-laboral' ? 'pos-laboral' : 'laboral'}
        onSaved={invalidate}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Eliminar período horário?"
        description={
          confirmDelete
            ? `Pretende eliminar o bloco de ${DAYS_OF_WEEK[confirmDelete.day_of_week]} (${confirmDelete.start_time.slice(0, 5)}–${confirmDelete.end_time.slice(0, 5)})?`
            : ''
        }
        confirmLabel="Eliminar"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}
      />
    </div>
  );
}
