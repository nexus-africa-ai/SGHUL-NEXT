import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Eye,
  GitCompareArrows,
  History,
  RotateCcw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/StateFeedback';
import { Badge } from '@/components/ui/badge';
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
  DialogFooter,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { ApiClientError } from '@/lib/http';
import { coursesService, semestersService } from '@/services/academic.service';
import { publicationsService } from '@/services/publications.service';
import {
  DAYS_OF_WEEK,
  PUBLICATION_STATUS_LABELS,
  type AuditLogEntry,
  type ScheduleVersion,
} from '@/types/api';

const FILTER_ALL = '__all__';

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function AuditVersionsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Filtros Auditoria
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState(FILTER_ALL);
  const [actorFilter, setActorFilter] = useState(FILTER_ALL);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [selectedAudit, setSelectedAudit] = useState<AuditLogEntry | null>(null);

  // Filtros Versões
  const [verSemesterId, setVerSemesterId] = useState(FILTER_ALL);
  const [verCourseId, setVerCourseId] = useState(FILTER_ALL);
  const [inspectVersionId, setInspectVersionId] = useState<number | null>(null);
  const [compareBaseId, setCompareBaseId] = useState('');
  const [compareTargetId, setCompareTargetId] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<ScheduleVersion | null>(null);
  const [restoreReason, setRestoreReason] = useState('');
  const [restoreSubmitting, setRestoreSubmitting] = useState(false);

  const auditQuery = useQuery({
    queryKey: ['audit-logs', search, actionFilter, actorFilter, dateFrom, dateTo, page],
    queryFn: ({ signal }) =>
      publicationsService.listAuditLogs(
        {
          search: search.trim() || undefined,
          action: actionFilter !== FILTER_ALL ? actionFilter : undefined,
          user_id: actorFilter !== FILTER_ALL ? actorFilter : undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          page,
          per_page: 20,
        },
        signal
      ),
  });

  const semestersQuery = useQuery({
    queryKey: ['audit-semesters'],
    queryFn: ({ signal }) => semestersService.list(undefined, signal),
  });

  const coursesQuery = useQuery({
    queryKey: ['audit-courses'],
    queryFn: ({ signal }) => coursesService.list({ per_page: 100 }, signal),
  });

  const versionsQuery = useQuery({
    queryKey: ['schedule-versions', verSemesterId, verCourseId],
    queryFn: ({ signal }) =>
      publicationsService.listVersions(
        {
          semester_id: verSemesterId !== FILTER_ALL ? verSemesterId : undefined,
          course_id: verCourseId !== FILTER_ALL ? verCourseId : undefined,
        },
        signal
      ),
  });

  const versionDetailQuery = useQuery({
    queryKey: ['schedule-version-detail', inspectVersionId],
    enabled: Boolean(inspectVersionId),
    queryFn: ({ signal }) => publicationsService.showVersion(inspectVersionId!, signal),
  });

  const versions = versionsQuery.data ?? [];

  useEffect(() => {
    if (versions.length >= 2) {
      const sameScope = versions.filter(
        (v) =>
          v.course_id === versions[0].course_id && v.semester_id === versions[0].semester_id
      );
      if (sameScope.length >= 2) {
        setCompareTargetId(String(sameScope[0].id));
        setCompareBaseId(String(sameScope[1].id));
        return;
      }
    }
    setCompareBaseId('');
    setCompareTargetId('');
  }, [versions]);

  const compareQuery = useQuery({
    queryKey: ['audit-version-compare', compareBaseId, compareTargetId],
    enabled:
      Boolean(compareBaseId) &&
      Boolean(compareTargetId) &&
      compareBaseId !== compareTargetId,
    queryFn: ({ signal }) =>
      publicationsService.compareVersions(Number(compareBaseId), Number(compareTargetId), signal),
  });

  const handleRestore = async () => {
    if (!restoreTarget) return;
    setRestoreSubmitting(true);
    try {
      const res = await publicationsService.restoreVersion(
        restoreTarget.id,
        restoreReason.trim() || undefined
      );
      toast.success(res.message ?? 'Versão restaurada para rascunho.');
      setRestoreTarget(null);
      setRestoreReason('');
      await queryClient.invalidateQueries({ queryKey: ['schedule-versions'] });
      await queryClient.invalidateQueries({ queryKey: ['publications'] });
      await queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : 'Erro ao restaurar versão.'
      );
    } finally {
      setRestoreSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Auditoria e Histórico de Versões
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Rastreabilidade integral das operações administrativas e histórico imutável das versões de horários geradas, aprovadas e publicadas.
        </p>
      </div>

      <Tabs defaultValue="audit">
        <TabsList>
          <TabsTrigger value="audit" className="gap-1.5">
            <ShieldCheck className="h-4 w-4" />
            Registo de Auditoria
          </TabsTrigger>
          <TabsTrigger value="versions" className="gap-1.5">
            <History className="h-4 w-4" />
            Versões de Horários ({versions.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Registos de Auditoria */}
        <TabsContent value="audit" className="space-y-4 pt-4">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base">Filtros de Auditoria</CardTitle>
              <CardDescription>
                Pesquise por acção, responsável, entidade ou intervalo de datas.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-5">
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs">Pesquisa</Label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    placeholder="Acção, utilizador ou entidade..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Acção</Label>
                <Select
                  value={actionFilter}
                  onValueChange={(v) => {
                    setActionFilter(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={FILTER_ALL}>Todas</SelectItem>
                    {(auditQuery.data?.meta.actions ?? []).map((act) => (
                      <SelectItem key={act} value={act}>
                        {act}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Utilizador</Label>
                <Select
                  value={actorFilter}
                  onValueChange={(v) => {
                    setActorFilter(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={FILTER_ALL}>Todos</SelectItem>
                    {(auditQuery.data?.meta.actors ?? []).map((u) => (
                      <SelectItem key={u.id} value={String(u.id)}>
                        {u.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">De</Label>
                  <Input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Até</Label>
                  <Input
                    type="date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {auditQuery.isLoading ? (
            <LoadingState rows={6} />
          ) : auditQuery.isError ? (
            <ErrorState
              message={
                auditQuery.error instanceof ApiClientError
                  ? auditQuery.error.message
                  : 'Não foi possível carregar os registos de auditoria.'
              }
              onRetry={() => void auditQuery.refetch()}
            />
          ) : (auditQuery.data?.data ?? []).length === 0 ? (
            <EmptyState
              title="Sem registos de auditoria"
              description="Nenhum evento corresponde aos filtros seleccionados."
            />
          ) : (
            <Card>
              <CardContent className="overflow-x-auto pt-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data / Hora</TableHead>
                      <TableHead>Utilizador</TableHead>
                      <TableHead>Acção</TableHead>
                      <TableHead>Entidade</TableHead>
                      <TableHead>IP</TableHead>
                      <TableHead className="text-right">Detalhes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(auditQuery.data?.data ?? []).map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell className="text-xs tabular-nums">
                          {formatDateTime(entry.created_at)}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium text-foreground">
                            {entry.user?.name ?? 'Sistema / Anónimo'}
                          </div>
                          {entry.user?.email && (
                            <div className="text-muted-foreground">{entry.user.email}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-mono text-xs">
                            {entry.action}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {entry.auditable_type.split('\\').pop()}
                          {entry.auditable_id ? ` #${entry.auditable_id}` : ''}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {entry.ip_address ?? '-'}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedAudit(entry)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Payload
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {auditQuery.data && auditQuery.data.meta.last_page > 1 && (
                  <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      Página {auditQuery.data.meta.current_page} de{' '}
                      {auditQuery.data.meta.last_page} ({auditQuery.data.meta.total} registos)
                    </span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        Anterior
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={page >= auditQuery.data.meta.last_page}
                        onClick={() => setPage((p) => p + 1)}
                      >
                        Seguinte
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Tab 2: Versões e Comparação */}
        <TabsContent value="versions" className="space-y-4 pt-4">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base">Filtrar Versões Imutáveis</CardTitle>
              <CardDescription>
                Versões publicadas nunca são apagadas. Consulte snapshots antigos, compare alterações ou restaure para um novo rascunho.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Semestre</Label>
                <Select value={verSemesterId} onValueChange={setVerSemesterId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={FILTER_ALL}>Todos os semestres</SelectItem>
                    {(semestersQuery.data ?? []).map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.academic_year ? `${s.academic_year} · ` : ''}
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Curso</Label>
                <Select value={verCourseId} onValueChange={setVerCourseId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={FILTER_ALL}>Todos os cursos</SelectItem>
                    {(coursesQuery.data?.data ?? []).map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.code} · {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {versionsQuery.isLoading ? (
            <LoadingState rows={5} />
          ) : versions.length === 0 ? (
            <EmptyState
              title="Sem versões registadas"
              description="As versões são criadas automaticamente ao submeter, aprovar, rejeitar, publicar ou restaurar horários."
            />
          ) : (
            <>
              <Card>
                <CardContent className="overflow-x-auto pt-6">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Semestre</TableHead>
                        <TableHead>Curso</TableHead>
                        <TableHead>Versão</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead>Aulas</TableHead>
                        <TableHead>Autor</TableHead>
                        <TableHead>Data</TableHead>
                        <TableHead>Resumo</TableHead>
                        <TableHead className="text-right">Acções</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {versions.map((v) => (
                        <TableRow key={v.id}>
                          <TableCell className="text-xs">{v.semester_name ?? '-'}</TableCell>
                          <TableCell className="text-xs font-medium">
                            {v.course_code} · {v.course_name}
                          </TableCell>
                          <TableCell className="font-mono text-xs font-semibold">
                            v{v.version_number}
                          </TableCell>
                          <TableCell>
                            <Badge variant={v.status === 'published' ? 'default' : 'outline'}>
                              {v.status_label ?? PUBLICATION_STATUS_LABELS[v.status]}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs tabular-nums">
                            {v.lessons_count ?? 0}
                          </TableCell>
                          <TableCell className="text-xs">{v.created_by_name ?? '-'}</TableCell>
                          <TableCell className="text-xs tabular-nums">
                            {formatDateTime(v.created_at)}
                          </TableCell>
                          <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                            {v.change_summary}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setInspectVersionId(v.id)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Ver
                              </Button>
                              {user?.role === 'admin' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setRestoreTarget(v);
                                    setRestoreReason('');
                                  }}
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Restaurar
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              {versions.length >= 2 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <GitCompareArrows className="h-4 w-4 text-primary" />
                      Comparação entre Versões
                    </CardTitle>
                    <CardDescription>
                      Compare duas versões para auditar aulas adicionadas, removidas e modificadas.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label className="mb-1 block text-xs">Versão Base</Label>
                        <Select value={compareBaseId} onValueChange={setCompareBaseId}>
                          <SelectTrigger>
                            <SelectValue placeholder="Seleccione..." />
                          </SelectTrigger>
                          <SelectContent>
                            {versions.map((v) => (
                              <SelectItem key={v.id} value={String(v.id)}>
                                {v.course_code} · v{v.version_number} ({v.status_label})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="mb-1 block text-xs">Versão Comparada</Label>
                        <Select value={compareTargetId} onValueChange={setCompareTargetId}>
                          <SelectTrigger>
                            <SelectValue placeholder="Seleccione..." />
                          </SelectTrigger>
                          <SelectContent>
                            {versions.map((v) => (
                              <SelectItem key={v.id} value={String(v.id)}>
                                {v.course_code} · v{v.version_number} ({v.status_label})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {compareQuery.data && (
                      <div className="space-y-3 text-xs">
                        <div className="flex flex-wrap gap-4 rounded border border-border bg-muted/30 p-3 tabular-nums">
                          <span>
                            Adicionadas: <strong>{compareQuery.data.summary.added_count}</strong>
                          </span>
                          <span>
                            Removidas: <strong>{compareQuery.data.summary.removed_count}</strong>
                          </span>
                          <span>
                            Alteradas: <strong>{compareQuery.data.summary.changed_count}</strong>
                          </span>
                          <span>
                            Inalteradas: <strong>{compareQuery.data.summary.unchanged_count}</strong>
                          </span>
                        </div>
                        {compareQuery.data.changed.map((ch, idx) => (
                          <div key={idx} className="rounded border border-border p-2">
                            <strong>
                              {ch.class_code} · {ch.subject_name}:
                            </strong>{' '}
                            {ch.changes.join(' | ')}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </TabsContent>
      </Tabs>

      {/* Dialog Detalhe Auditoria */}
      <Dialog
        open={Boolean(selectedAudit)}
        onOpenChange={(open) => !open && setSelectedAudit(null)}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Registo de Auditoria #{selectedAudit?.id}</DialogTitle>
            <DialogDescription>
              {selectedAudit?.action} · {formatDateTime(selectedAudit?.created_at)}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <Label className="mb-1 block text-xs font-semibold">Valores Anteriores</Label>
              <pre className="max-h-64 overflow-auto rounded border border-border bg-muted/40 p-2.5 font-mono text-[11px]">
                {JSON.stringify(selectedAudit?.old_values ?? null, null, 2)}
              </pre>
            </div>
            <div>
              <Label className="mb-1 block text-xs font-semibold">Novos Valores</Label>
              <pre className="max-h-64 overflow-auto rounded border border-border bg-muted/40 p-2.5 font-mono text-[11px]">
                {JSON.stringify(selectedAudit?.new_values ?? null, null, 2)}
              </pre>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog Snapshot da Versão */}
      <Dialog
        open={Boolean(inspectVersionId)}
        onOpenChange={(open) => !open && setInspectVersionId(null)}
      >
        <DialogContent className="max-h-[88vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Snapshot v{versionDetailQuery.data?.version_number ?? ''} —{' '}
              {versionDetailQuery.data?.course_name ?? ''}
            </DialogTitle>
            <DialogDescription>{versionDetailQuery.data?.change_summary}</DialogDescription>
          </DialogHeader>
          {versionDetailQuery.isLoading ? (
            <LoadingState rows={4} />
          ) : versionDetailQuery.data ? (
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Turma</TableHead>
                    <TableHead>Dia</TableHead>
                    <TableHead>Horário</TableHead>
                    <TableHead>Disciplina</TableHead>
                    <TableHead>Docente</TableHead>
                    <TableHead>Sala</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {versionDetailQuery.data.snapshot_payload.map((s, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="text-xs font-medium">{s.class_code}</TableCell>
                      <TableCell className="text-xs">
                        {s.day_label ?? DAYS_OF_WEEK[s.day_of_week] ?? '-'}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {s.start_time} - {s.end_time}
                      </TableCell>
                      <TableCell className="text-xs">{s.subject_name}</TableCell>
                      <TableCell className="text-xs">{s.teacher_name}</TableCell>
                      <TableCell className="text-xs">{s.room_code}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Dialog Restaurar Versão */}
      <Dialog
        open={Boolean(restoreTarget)}
        onOpenChange={(open) => !restoreSubmitting && !open && setRestoreTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restaurar Versão v{restoreTarget?.version_number}</DialogTitle>
            <DialogDescription>
              Reabre a versão seleccionada como um novo rascunho de {restoreTarget?.course_name}. As versões anteriores são mantidas intactas.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="audit-restore-reason">Motivo da Restauração (Opcional)</Label>
            <Textarea
              id="audit-restore-reason"
              rows={3}
              value={restoreReason}
              onChange={(e) => setRestoreReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={restoreSubmitting}
              onClick={() => setRestoreTarget(null)}
            >
              Cancelar
            </Button>
            <Button disabled={restoreSubmitting} onClick={() => void handleRestore()}>
              {restoreSubmitting ? 'A restaurar...' : 'Confirmar Restauração'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
