import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CalendarClock,
  Check,
  Lock,
  MessageSquare,
  RotateCcw,
  Save,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { availabilityService, teachersService } from '@/services/academic.service';
import { DAYS_OF_WEEK, REGIME_LABELS, type Period, type Regime } from '@/types/api';

export function AvailabilityPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');
  const [regimeTab, setRegimeTab] = useState<Regime>('laboral');
  const [unavailableMap, setUnavailableMap] = useState<Record<number, string | null>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [reasonTarget, setReasonTarget] = useState<Period | null>(null);
  const [reasonDraft, setReasonDraft] = useState('');

  const optionsQuery = useQuery({
    queryKey: ['teachers', 'availability-options'],
    queryFn: ({ signal }) => teachersService.availabilityOptions(signal),
  });

  useEffect(() => {
    const list = optionsQuery.data ?? [];
    if (!selectedTeacherId && list.length > 0) {
      const ownMatch = user?.teacher_id
        ? list.find((t) => t.id === user.teacher_id)
        : undefined;
      setSelectedTeacherId(String(ownMatch?.id ?? list[0].id));
    }
  }, [optionsQuery.data, selectedTeacherId, user?.teacher_id]);

  const activeTeacherId = selectedTeacherId ? Number(selectedTeacherId) : null;

  const availabilityQuery = useQuery({
    queryKey: ['teacher-availability', activeTeacherId],
    queryFn: ({ signal }) => availabilityService.get(activeTeacherId as number, signal),
    enabled: activeTeacherId !== null,
  });

  useEffect(() => {
    if (!availabilityQuery.data) return;
    const next: Record<number, string | null> = {};
    for (const item of availabilityQuery.data.unavailable) {
      next[item.period_id] = item.reason ?? null;
    }
    setUnavailableMap(next);
    setIsDirty(false);
  }, [availabilityQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () => {
      if (activeTeacherId === null) throw new Error('Docente não seleccionado.');
      const payload = Object.entries(unavailableMap).map(([periodId, reason]) => ({
        period_id: Number(periodId),
        reason: reason?.trim() || null,
      }));
      return availabilityService.update(activeTeacherId, payload);
    },
    onSuccess: async () => {
      toast.success('Disponibilidade docente guardada com sucesso.');
      setIsDirty(false);
      await queryClient.invalidateQueries({
        queryKey: ['teacher-availability', activeTeacherId],
      });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : 'Não foi possível guardar a disponibilidade.'
      );
    },
  });

  const periodsForRegime = useMemo(() => {
    const all = availabilityQuery.data?.periods ?? [];
    return all.filter((p) => p.regime === regimeTab);
  }, [availabilityQuery.data, regimeTab]);

  const timeRows = useMemo(() => {
    const map = new Map<string, { start: string; end: string; byDay: Record<number, Period> }>();
    for (const period of periodsForRegime) {
      const key = `${period.start_time.slice(0, 5)}-${period.end_time.slice(0, 5)}`;
      if (!map.has(key)) {
        map.set(key, {
          start: period.start_time.slice(0, 5),
          end: period.end_time.slice(0, 5),
          byDay: {},
        });
      }
      map.get(key)!.byDay[period.day_of_week] = period;
    }
    return Array.from(map.values()).sort((a, b) => a.start.localeCompare(b.start));
  }, [periodsForRegime]);

  const scheduledSet = useMemo(
    () => new Set(availabilityQuery.data?.scheduled_period_ids ?? []),
    [availabilityQuery.data]
  );

  const togglePeriod = (period: Period) => {
    setUnavailableMap((prev) => {
      const next = { ...prev };
      if (Object.prototype.hasOwnProperty.call(next, period.id)) {
        delete next[period.id];
      } else {
        next[period.id] = null;
      }
      return next;
    });
    setIsDirty(true);
  };

  const clearRegimeUnavailability = () => {
    setUnavailableMap((prev) => {
      const next = { ...prev };
      for (const p of periodsForRegime) {
        delete next[p.id];
      }
      return next;
    });
    setIsDirty(true);
  };

  const teacherOptions = optionsQuery.data ?? [];
  const totalUnavailable = Object.keys(unavailableMap).length;
  const totalPeriods = availabilityQuery.data?.periods.length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Disponibilidade Docente
          </h1>
          <p className="text-sm text-muted-foreground">
            Clique nos blocos semanais para assinalar períodos indisponíveis antes da geração de horários.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {teacherOptions.length > 1 && (
            <Select
              value={selectedTeacherId}
              onValueChange={(v) => setSelectedTeacherId(v)}
            >
              <SelectTrigger className="w-[240px]" aria-label="Seleccionar docente">
                <SelectValue placeholder="Seleccione um docente..." />
              </SelectTrigger>
              <SelectContent>
                {teacherOptions.map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    {t.code} · {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Button
            onClick={() => saveMutation.mutate()}
            disabled={!isDirty || saveMutation.isPending || activeTeacherId === null}
            className="gap-2"
          >
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? 'A guardar...' : 'Guardar disponibilidade'}
          </Button>
        </div>
      </div>

      {optionsQuery.isLoading ? (
        <LoadingState rows={4} />
      ) : optionsQuery.isError ? (
        <ErrorState
          message={
            optionsQuery.error instanceof Error
              ? optionsQuery.error.message
              : 'Não foi possível carregar os docentes disponíveis.'
          }
          onRetry={() => optionsQuery.refetch()}
        />
      ) : teacherOptions.length === 0 ? (
        <EmptyState
          title="Sem ficha de docente associada"
          description="A sua conta não está vinculada a nenhum docente registado. Solicite a associação ao Administrador em Utilizadores."
        />
      ) : availabilityQuery.isLoading ? (
        <LoadingState rows={6} />
      ) : availabilityQuery.isError ? (
        <ErrorState
          message={
            availabilityQuery.error instanceof Error
              ? availabilityQuery.error.message
              : 'Não foi possível carregar a grelha de disponibilidade.'
          }
          onRetry={() => availabilityQuery.refetch()}
        />
      ) : availabilityQuery.data ? (
        <Card>
          <CardHeader className="pb-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarClock className="h-4 w-4 text-primary" />
                  {availabilityQuery.data.teacher.code} · {availabilityQuery.data.teacher.name}
                </CardTitle>
                <CardDescription className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    {availabilityQuery.data.teacher.department?.name ?? 'Sem departamento'}
                  </span>
                  <span className="tabular-nums">
                    Disponíveis: <strong>{totalPeriods - totalUnavailable}</strong> / {totalPeriods} blocos
                  </span>
                  <span className="tabular-nums">
                    Indisponíveis: <strong>{totalUnavailable}</strong>
                  </span>
                  {isDirty && (
                    <span className="text-amber-700 dark:text-amber-400 font-medium">
                      Alterações por guardar
                    </span>
                  )}
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Tabs
                  value={regimeTab}
                  onValueChange={(v) => setRegimeTab(v as Regime)}
                >
                  <TabsList>
                    <TabsTrigger value="laboral">Laboral</TabsTrigger>
                    <TabsTrigger value="pos-laboral">Pós-laboral</TabsTrigger>
                  </TabsList>
                </Tabs>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={clearRegimeUnavailability}
                  disabled={periodsForRegime.length === 0}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Libertar {REGIME_LABELS[regimeTab]}
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {timeRows.length === 0 ? (
              <EmptyState
                title={`Sem períodos horários no regime ${REGIME_LABELS[regimeTab]}`}
                description="Registe períodos horários primeiro em Estrutura Académica → Períodos Horários."
              />
            ) : (
              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full min-w-[740px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/40">
                      <th className="w-32 px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Bloco
                      </th>
                      {DAYS_OF_WEEK.map((day) => (
                        <th
                          key={day}
                          className="px-2 py-2.5 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                        >
                          {day}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {timeRows.map((row) => (
                      <tr key={`${row.start}-${row.end}`}>
                        <td className="px-3 py-2.5 font-mono text-xs font-semibold text-foreground tabular-nums bg-muted/20">
                          {row.start} – {row.end}
                        </td>
                        {DAYS_OF_WEEK.map((_, dayIdx) => {
                          const period = row.byDay[dayIdx];
                          if (!period) {
                            return (
                              <td
                                key={dayIdx}
                                className="p-1.5 text-center text-xs text-muted-foreground/50"
                              >
                                —
                              </td>
                            );
                          }

                          const isUnavailable = Object.prototype.hasOwnProperty.call(
                            unavailableMap,
                            period.id
                          );
                          const reason = unavailableMap[period.id];
                          const isScheduled = scheduledSet.has(period.id);

                          return (
                            <td key={dayIdx} className="p-1.5 align-top">
                              <div
                                className={`flex flex-col gap-1 rounded-md border p-2 transition-colors ${
                                  isUnavailable
                                    ? 'border-destructive/40 bg-destructive/10 text-destructive'
                                    : 'border-emerald-600/25 bg-emerald-500/5 text-emerald-800 dark:text-emerald-300'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => togglePeriod(period)}
                                  className="flex w-full items-center justify-between gap-1 text-left text-xs font-medium focus:outline-none"
                                  aria-pressed={isUnavailable}
                                >
                                  <span className="flex items-center gap-1">
                                    {isUnavailable ? (
                                      <>
                                        <XCircle className="h-3.5 w-3.5 shrink-0" />
                                        Indisponível
                                      </>
                                    ) : (
                                      <>
                                        <Check className="h-3.5 w-3.5 shrink-0" />
                                        Disponível
                                      </>
                                    )}
                                  </span>
                                  {isScheduled && (
                                    <span title="Possui aula marcada neste bloco">
                                      <Lock className="h-3 w-3 opacity-75" />
                                    </span>
                                  )}
                                </button>

                                {isUnavailable && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReasonTarget(period);
                                      setReasonDraft(reason ?? '');
                                    }}
                                    className="flex items-center gap-1 truncate text-[11px] underline decoration-dotted opacity-85 hover:opacity-100 text-left"
                                  >
                                    <MessageSquare className="h-3 w-3 shrink-0" />
                                    {reason ? reason : 'Adicionar motivo'}
                                  </button>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 border-t border-border pt-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
                Disponível para alocação
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-destructive" />
                Indisponível (o motor evita este bloco)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" />
                Possui aula alocada no semestre activo
              </span>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Dialog open={Boolean(reasonTarget)} onOpenChange={(o) => !o && setReasonTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <AlertCircle className="h-4 w-4 text-primary" />
              Justificação de Indisponibilidade
            </DialogTitle>
            <DialogDescription>
              {reasonTarget
                ? `${DAYS_OF_WEEK[reasonTarget.day_of_week]} · ${reasonTarget.start_time.slice(0, 5)}–${reasonTarget.end_time.slice(0, 5)}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="unavail-reason">Motivo (opcional)</Label>
              <Input
                id="unavail-reason"
                maxLength={180}
                placeholder="Ex: Reunião departamental / Pós-graduação"
                value={reasonDraft}
                onChange={(e) => setReasonDraft(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setReasonTarget(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={() => {
                  if (!reasonTarget) return;
                  setUnavailableMap((prev) => ({
                    ...prev,
                    [reasonTarget.id]: reasonDraft.trim() || null,
                  }));
                  setIsDirty(true);
                  setReasonTarget(null);
                }}
              >
                Aplicar motivo
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
