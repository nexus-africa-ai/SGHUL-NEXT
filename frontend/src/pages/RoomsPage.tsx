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
  DoorOpen,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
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
import {
  ROOM_TYPE_VALUES,
  roomSchema,
  type RoomFormValues,
} from '@/lib/validation';
import { roomsService } from '@/services/academic.service';
import type { Room } from '@/types/api';

const FILTER_ALL = '__all__';

function RoomFormDialog({
  open,
  onOpenChange,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Room | null;
  onSaved: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RoomFormValues>({
    resolver: zodResolver(roomSchema),
    defaultValues: {
      code: '',
      name: '',
      capacity: 40,
      location: '',
      type: 'Sala de aula',
      is_available: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset({
      code: editing?.code ?? '',
      name: editing?.name ?? '',
      capacity: editing?.capacity ?? 40,
      location: editing?.location ?? '',
      type: editing?.type ?? 'Sala de aula',
      is_available: editing ? editing.is_available : true,
    });
  }, [open, editing, reset]);

  const onSubmit = async (values: RoomFormValues) => {
    setServerError(null);
    const payload = {
      code: values.code,
      name: values.name?.trim() || null,
      capacity: values.capacity,
      location: values.location?.trim() || null,
      type: values.type,
      is_available: values.is_available,
    };
    try {
      if (editing) {
        await roomsService.update(editing.id, payload);
        toast.success('Sala actualizada com sucesso.');
      } else {
        await roomsService.create(payload);
        toast.success('Sala registada com sucesso.');
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível guardar os dados da sala.');
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <DoorOpen className="h-5 w-5 text-primary" />
            {editing ? 'Editar Sala' : 'Nova Sala / Laboratório'}
          </DialogTitle>
          <DialogDescription>
            Registe a capacidade útil, tipologia e localização no campus.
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
              <Label htmlFor="room-code">Código</Label>
              <Input id="room-code" placeholder="EX: A101" {...register('code')} />
              {errors.code && (
                <p className="text-xs text-destructive">{errors.code.message}</p>
              )}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="room-name">Designação (opcional)</Label>
              <Input
                id="room-name"
                placeholder="Ex: Laboratório de Informática 1"
                {...register('name')}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Tipologia</Label>
              <Controller
                control={control}
                name="type"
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
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="room-capacity">Capacidade (lugares)</Label>
              <Input
                id="room-capacity"
                type="number"
                min={1}
                max={2000}
                {...register('capacity', { valueAsNumber: true })}
              />
              {errors.capacity && (
                <p className="text-xs text-destructive">{errors.capacity.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="room-location">Localização / Edifício</Label>
            <Input
              id="room-location"
              placeholder="Ex: Bloco B · 1.º Andar"
              {...register('location')}
            />
          </div>

          <div className="flex items-center justify-between rounded-md border border-border px-3 py-2.5">
            <div>
              <Label htmlFor="room-avail" className="text-sm font-medium">
                Sala disponível para alocação
              </Label>
              <p className="text-xs text-muted-foreground">
                Salas em manutenção ou reservadas não entram na geração automática.
              </p>
            </div>
            <Controller
              control={control}
              name="is_available"
              render={({ field }) => (
                <Switch
                  id="room-avail"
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
              {isSubmitting ? 'A guardar...' : editing ? 'Guardar alterações' : 'Registar sala'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RoomsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState(FILTER_ALL);
  const [availFilter, setAvailFilter] = useState(FILTER_ALL);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Room | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Room | null>(null);

  const roomsQuery = useQuery({
    queryKey: ['rooms', { search, typeFilter, availFilter, page }],
    queryFn: ({ signal }) =>
      roomsService.list(
        {
          search: search.trim() || undefined,
          type: typeFilter === FILTER_ALL ? undefined : typeFilter,
          is_available: availFilter === FILTER_ALL ? undefined : availFilter,
          page,
          per_page: 12,
        },
        signal
      ),
    placeholderData: keepPreviousData,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['rooms'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const toggleMutation = useMutation({
    mutationFn: (room: Room) =>
      roomsService.toggleAvailable(room.id, !room.is_available),
    onSuccess: async (_, room) => {
      toast.success(
        room.is_available
          ? 'Sala marcada como indisponível.'
          : 'Sala marcada como disponível.'
      );
      await invalidate();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Erro ao actualizar disponibilidade.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => roomsService.remove(id),
    onSuccess: async () => {
      toast.success('Sala eliminada com sucesso.');
      setConfirmDelete(null);
      await invalidate();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Não foi possível eliminar a sala.');
    },
  });

  const items = roomsQuery.data?.data ?? [];
  const meta = roomsQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Salas e Infraestrutura
          </h1>
          <p className="text-sm text-muted-foreground">
            Salas de aula, laboratórios e anfiteatros disponíveis para calendarização.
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
          Nova sala
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Inventário de Salas</CardTitle>
          <CardDescription>
            Controle a capacidade, tipologia e estado de disponibilidade de cada espaço.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <DataTableToolbar
            searchValue={search}
            onSearchChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            searchPlaceholder="Pesquisar código, nome ou bloco..."
            filters={
              <div className="flex flex-wrap gap-2">
                <Select
                  value={typeFilter}
                  onValueChange={(v) => {
                    setTypeFilter(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-[180px]" aria-label="Filtrar por tipologia">
                    <SelectValue placeholder="Tipologia" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={FILTER_ALL}>Todas as tipologias</SelectItem>
                    {ROOM_TYPE_VALUES.map((rt) => (
                      <SelectItem key={rt} value={rt}>
                        {rt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={availFilter}
                  onValueChange={(v) => {
                    setAvailFilter(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-[170px]" aria-label="Filtrar por disponibilidade">
                    <SelectValue placeholder="Disponibilidade" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={FILTER_ALL}>Todas as salas</SelectItem>
                    <SelectItem value="true">Disponíveis</SelectItem>
                    <SelectItem value="false">Indisponíveis</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            }
          />

          {roomsQuery.isLoading ? (
            <LoadingState rows={5} />
          ) : roomsQuery.isError ? (
            <ErrorState
              message={
                roomsQuery.error instanceof Error
                  ? roomsQuery.error.message
                  : 'Não foi possível carregar as salas.'
              }
              onRetry={() => roomsQuery.refetch()}
              isRetrying={roomsQuery.isFetching}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="Nenhuma sala encontrada"
              description="Registe uma nova sala ou ajuste os filtros."
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Código</TableHead>
                      <TableHead>Designação / Localização</TableHead>
                      <TableHead>Tipologia</TableHead>
                      <TableHead className="text-right">Capacidade</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Acções</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((room) => (
                      <TableRow key={room.id}>
                        <TableCell className="font-mono text-xs font-semibold text-primary">
                          {room.code}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">
                            {room.name || `Sala ${room.code}`}
                          </div>
                          {room.location && (
                            <div className="text-xs text-muted-foreground">{room.location}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center rounded border border-border bg-muted/40 px-2 py-0.5 text-xs font-medium">
                            {room.type}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {room.capacity} lugares
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                            <span
                              className={`h-2 w-2 rounded-sm ${
                                room.is_available ? 'bg-emerald-600' : 'bg-amber-600'
                              }`}
                            />
                            {room.is_available ? 'Disponível' : 'Indisponível'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Acções para ${room.code}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditing(room);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                Editar
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => toggleMutation.mutate(room)}
                                disabled={toggleMutation.isPending}
                              >
                                <Power className="mr-2 h-4 w-4" />
                                {room.is_available ? 'Marcar indisponível' : 'Marcar disponível'}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setConfirmDelete(room)}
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

      <RoomFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        onSaved={invalidate}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Eliminar sala?"
        description={`Pretende eliminar a sala «${confirmDelete?.code}»? Salas com aulas marcadas não podem ser eliminadas; desactive a disponibilidade em alternativa.`}
        confirmLabel="Eliminar"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => confirmDelete && deleteMutation.mutate(confirmDelete.id)}
      />
    </div>
  );
}
