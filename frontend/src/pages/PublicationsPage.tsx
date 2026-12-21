import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Eye,
  FileDown,
  FileSpreadsheet,
  GitCompareArrows,
  History,
  Lock,
  RotateCcw,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/StateFeedback';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { publicationTransitionSchema, versionRestoreSchema } from '@/lib/validation';
import { semestersService } from '@/services/academic.service';
import { publicationsService } from '@/services/publications.service';
import {
  DAYS_OF_WEEK,
  PUBLICATION_STATUS_LABELS,
  type PublicationActionOption,
  type PublicationStatus,
  type SchedulePublication,
  type ScheduleVersion,
} from '@/types/api';

function statusBadgeVariant(
  status: PublicationStatus
): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'published':
      return 'default';
    case 'approved':
    case 'academically_validated':
    case 'in_validation':
      return 'secondary';
    case 'archived':
      return 'outline';
    default:
      return 'outline';
  }
}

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
  });
}

export function PublicationsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [semesterId, setSemesterId] = useState<string>('');
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // Diálogo de transição
  const [transitionDialog, setTransitionDialog] = useState<{
    open: boolean;
    item: SchedulePublication | null;
    action: PublicationActionOption | null;
  }>({ open: false, item: null, action: null });
  const [transitionNotes, setTransitionNotes] = useState('');
  const [transitionError, setTransitionError] = useState<string | null>(null);
  const [transitionSubmitting, setTransitionSubmitting] = useState(false);

  // Diálogo de restauração
  const [restoreTarget, setRestoreTarget] = useState<ScheduleVersion | null>(null);
  const [restoreReason, setRestoreReason] = useState('');
  const [restoreSubmitting, setRestoreSubmitting] = useState(false);

  // Comparação de versões dentro do detalhe
  const [compareBaseId, setCompareBaseId] = useState<string>('');
  const [compareTargetId, setCompareTargetId] = useState<string>('');
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  const semestersQuery = useQuery({
    queryKey: ['semesters', 'all-for-pub'],
    queryFn: ({ signal }) => semestersService.list(undefined, signal),
  });

  useEffect(() => {
    if (semesterId) return;
    const list = semestersQuery.data ?? [];
    const active = list.find((s) => s.is_active) ?? list[0];
    if (active) setSemesterId(String(active.id));
  }, [semestersQuery.data, semesterId]);

  const publicationsQuery = useQuery({
    queryKey: ['publications', semesterId],
    enabled: Boolean(semesterId),
    queryFn: ({ signal }) => publicationsService.list(semesterId, signal),
  });

  const detailQuery = useQuery({
    queryKey: ['publication-detail', selectedCourseId, semesterId],
    enabled: detailOpen && Boolean(selectedCourseId) && Boolean(semesterId),
    queryFn: ({ signal }) =>
      publicationsService.showCourse(selectedCourseId!, semesterId, signal),
  });

  const detailVersions = detailQuery.data?.versions ?? [];

  useEffect(() => {
    if (detailVersions.length >= 2) {
      setCompareTargetId(String(detailVersions[0].id));
      setCompareBaseId(String(detailVersions[1].id));
    } else {
      setCompareBaseId('');
      setCompareTargetId('');
    }
  }, [detailVersions.length, selectedCourseId]);

  const compareQuery = useQuery({
    queryKey: ['version-compare', compareBaseId, compareTargetId],
    enabled:
      detailOpen &&
      Boolean(compareBaseId) &&
      Boolean(compareTargetId) &&
      compareBaseId !== compareTargetId,
    queryFn: ({ signal }) =>
      publicationsService.compareVersions(Number(compareBaseId), Number(compareTargetId), signal),
  });

  const items = publicationsQuery.data?.items ?? [];

  const summaryCounts = useMemo(() => {
    return {
      total: items.length,
      published: items.filter((i) => i.status === 'published').length,
      inValidation: items.filter((i) => i.status === 'in_validation').length,
      academicValidated: items.filter((i) => i.status === 'academically_validated').length,
      approved: items.filter((i) => i.status === 'approved').length,
      draft: items.filter((i) => i.status === 'draft').length,
    };
  }, [items]);

  const openTransitionModal = (item: SchedulePublication, action: PublicationActionOption) => {
    setTransitionNotes('');
    setTransitionError(null);
    setTransitionDialog({ open: true, item, action });
  };

  const handleConfirmTransition = async () => {
    if (!transitionDialog.item || !transitionDialog.action) return;
    setTransitionError(null);

    const parsed = publicationTransitionSchema.safeParse({
      notes: transitionNotes,
      requiresNotes: transitionDialog.action.requires_notes,
    });
    if (!parsed.success) {
      setTransitionError(parsed.error.issues[0]?.message ?? 'Verifique as observações.');
      return;
    }

    setTransitionSubmitting(true);
    try {
      const res = await publicationsService.transition({
        semester_id: transitionDialog.item.semester_id,
        course_id: transitionDialog.item.course_id,
        target_status: transitionDialog.action.target_status,
        notes: transitionNotes.trim() || undefined,
      });
      toast.success(res.message ?? 'Estado da publicação actualizado.');
      setTransitionDialog({ open: false, item: null, action: null });
      await queryClient.invalidateQueries({ queryKey: ['publications'] });
      await queryClient.invalidateQueries({ queryKey: ['publication-detail'] });
      await queryClient.invalidateQueries({ queryKey: ['schedule-versions'] });
    } catch (err) {
      setTransitionError(
        err instanceof ApiClientError
          ? err.message
          : 'Não foi possível concluir a transição.'
      );
    } finally {
      setTransitionSubmitting(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    const parsed = versionRestoreSchema.safeParse({ reason: restoreReason });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Motivo inválido.');
      return;
    }

    setRestoreSubmitting(true);
    try {
      const res = await publicationsService.restoreVersion(restoreTarget.id, restoreReason.trim());
      toast.success(res.message ?? 'Versão restaurada para rascunho.');
      setRestoreTarget(null);
      setRestoreReason('');
      await queryClient.invalidateQueries({ queryKey: ['publications'] });
      await queryClient.invalidateQueries({ queryKey: ['publication-detail'] });
      await queryClient.invalidateQueries({ queryKey: ['schedule-versions'] });
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : 'Não foi possível restaurar a versão.'
      );
    } finally {
      setRestoreSubmitting(false);
    }
  };

  const handleExportCourse = async (courseId: number, format: 'pdf' | 'xlsx') => {
    const key = `${courseId}-${format}`;
    setExportingKey(key);
    try {
      await publicationsService.exportCourse(courseId, format, { semester_id: semesterId });
      toast.success(`Exportação ${format.toUpperCase()} concluída.`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Erro ao exportar horário.');
    } finally {
      setExportingKey(null);
    }
  };

  const semesters = semestersQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Publicação e Aprovação de Horários
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ciclo institucional controlado por curso: elaboração, validação, aprovação com segregação de funções, publicação e versionamento imutável.
          </p>
        </div>

        <div className="w-full sm:w-64">
          <Label className="mb-1 block text-xs text-muted-foreground">Semestre Lectivo</Label>
          <Select value={semesterId} onValueChange={setSemesterId}>
            <SelectTrigger>
              <SelectValue placeholder="Seleccione o semestre" />
            </SelectTrigger>
            <SelectContent>
              {semesters.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.academic_year ? `${s.academic_year} · ` : ''}
                  {s.name} {s.is_active ? '(Activo)' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Indicadores de resumo */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total de Cursos</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{summaryCounts.total}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Em tramitação</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-amber-600 dark:text-amber-400">
              {summaryCounts.inValidation + summaryCounts.academicValidated + summaryCounts.approved}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Publicados Oficialmente</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-emerald-600 dark:text-emerald-400">
              {summaryCounts.published}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Em Rascunho</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{summaryCounts.draft}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {user?.role === 'direccao' && (
        <Alert>
          <ShieldAlert className="h-4 w-4" />
          <AlertDescription className="text-xs">
            Validação institucional: ao aprovar ou pedir correcções, a versão submetida fica auditada. Quem submeteu o horário nunca pode aprovar a própria submissão.
          </AlertDescription>
        </Alert>
      )}

      {publicationsQuery.isLoading ? (
        <LoadingState rows={5} />
      ) : publicationsQuery.isError ? (
        <ErrorState
          message={
            publicationsQuery.error instanceof ApiClientError
              ? publicationsQuery.error.message
              : 'Não foi possível carregar o estado das publicações.'
          }
          onRetry={() => void publicationsQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Sem cursos disponíveis para este semestre"
          description="Verifique o cadastro de cursos activos ou seleccione outro semestre lectivo."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Estado Institucional por Curso</CardTitle>
            <CardDescription>
              Horários em validação, aprovados ou publicados ficam bloqueados contra edições directas; alterações exigem devolução para correcção ou abertura de nova versão.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Curso</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Cobertura / Qualidade</TableHead>
                  <TableHead>Integridade</TableHead>
                  <TableHead>Versão</TableHead>
                  <TableHead>Última Tramitação</TableHead>
                  <TableHead className="text-right">Acções</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const metrics = item.metrics;
                  const conflictsCount = metrics?.conflicts_count ?? 0;
                  const incompleteCount = metrics?.incomplete_assignments_count ?? 0;
                  const isLocked =
                    item.status === 'in_validation' ||
                    item.status === 'academically_validated' ||
                    item.status === 'approved' ||
                    item.status === 'published';

                  return (
                    <TableRow key={item.course_id}>
                      <TableCell>
                        <div className="font-medium text-foreground">
                          {item.course_code} · {item.course_name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {item.department_name ?? '-'}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <Badge variant={statusBadgeVariant(item.status)}>
                            {item.status_label ?? PUBLICATION_STATUS_LABELS[item.status]}
                          </Badge>
                          {isLocked && (
                            <span title="Bloqueado contra edições directas">
                              <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        <div className="font-medium text-foreground">
                          {metrics?.scheduled_lessons ?? 0}/{metrics?.required_lessons ?? 0} aulas
                        </div>
                        <div className="text-muted-foreground">
                          Qualidade: {metrics?.quality_score ?? 0}%
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {conflictsCount === 0 && incompleteCount === 0 && (metrics?.scheduled_lessons ?? 0) > 0 ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Pronto
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {conflictsCount} confl. · {incompleteCount} pend.
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {(item.current_version_number ?? 0) > 0
                          ? `v${item.current_version_number} (${item.versions_count ?? 1})`
                          : 'Inicial'}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {item.status === 'published' && item.published_at ? (
                          <div>
                            Publicado por {item.published_by_name ?? '-'} em{' '}
                            {formatDateTime(item.published_at)}
                          </div>
                        ) : item.status === 'approved' && item.approved_at ? (
                          <div>
                            Aprovado por {item.approved_by_name ?? '-'} em{' '}
                            {formatDateTime(item.approved_at)}
                          </div>
                        ) : item.status === 'in_validation' && item.submitted_at ? (
                          <div>
                            Submetido por {item.submitted_by_name ?? '-'} em{' '}
                            {formatDateTime(item.submitted_at)}
                          </div>
                        ) : item.rejection_reason ? (
                          <div className="text-destructive">
                            Devolvido: {item.rejection_reason}
                          </div>
                        ) : (
                          <div>Sem tramitação registada</div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedCourseId(item.course_id);
                              setDetailOpen(true);
                            }}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span className="hidden xl:inline">Inspeccionar</span>
                          </Button>

                          {(item.available_actions ?? []).map((action) => (
                            <Button
                              key={action.target_status}
                              size="sm"
                              variant={
                                action.variant === 'primary'
                                  ? 'default'
                                  : action.variant === 'destructive'
                                    ? 'destructive'
                                    : 'outline'
                              }
                              disabled={!action.allowed}
                              title={action.blocked_reason ?? undefined}
                              onClick={() => openTransitionModal(item, action)}
                            >
                              {action.target_status === 'in_validation' && (
                                <Send className="h-3.5 w-3.5" />
                              )}
                              {action.target_status === 'approved' && (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              {action.target_status === 'published' && (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              {action.target_status === 'draft' &&
                                item.status === 'in_validation' && (
                                  <XCircle className="h-3.5 w-3.5" />
                                )}
                              {action.target_status === 'draft' &&
                                item.status !== 'in_validation' && (
                                  <RotateCcw className="h-3.5 w-3.5" />
                                )}
                              {action.target_status === 'archived' && (
                                <Archive className="h-3.5 w-3.5" />
                              )}
                              <span>{action.label}</span>
                            </Button>
                          ))}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Diálogo de Inspecção Completa (Horário, Conflitos, Versões e Comparação) */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {detailQuery.data
                ? `${detailQuery.data.course.code} · ${detailQuery.data.course.name}`
                : 'Detalhes da Publicação'}
            </DialogTitle>
            <DialogDescription>
              {detailQuery.data
                ? `${detailQuery.data.semester.academic_year ?? ''} ${detailQuery.data.semester.name} · Estado actual: ${detailQuery.data.status_label} (v${detailQuery.data.current_version_number})`
                : 'A carregar diagnóstico do curso...'}
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isLoading ? (
            <LoadingState rows={4} />
          ) : detailQuery.isError ? (
            <ErrorState
              message="Não foi possível carregar o detalhe do curso."
              onRetry={() => void detailQuery.refetch()}
            />
          ) : detailQuery.data ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/30 p-3 text-xs">
                <div className="flex flex-wrap gap-4 tabular-nums">
                  <span>
                    Aulas: <strong>{detailQuery.data.metrics.scheduled_lessons}</strong> /{' '}
                    {detailQuery.data.metrics.required_lessons}
                  </span>
                  <span>
                    Conflitos: <strong>{detailQuery.data.metrics.conflicts_count}</strong>
                  </span>
                  <span>
                    Pendentes: <strong>{detailQuery.data.metrics.incomplete_assignments_count}</strong>
                  </span>
                  <span>
                    Qualidade: <strong>{detailQuery.data.metrics.quality_score}%</strong>
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={exportingKey !== null || detailQuery.data.schedules.length === 0}
                    onClick={() => void handleExportCourse(detailQuery.data.course.id, 'pdf')}
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={exportingKey !== null || detailQuery.data.schedules.length === 0}
                    onClick={() => void handleExportCourse(detailQuery.data.course.id, 'xlsx')}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    Excel
                  </Button>
                </div>
              </div>

              {detailQuery.data.rejection_reason && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription className="text-xs">
                    <strong>Observação / Correcção solicitada:</strong>{' '}
                    {detailQuery.data.rejection_reason}
                  </AlertDescription>
                </Alert>
              )}

              <Tabs defaultValue="diagnostic">
                <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-4">
                  <TabsTrigger value="diagnostic">Diagnóstico</TabsTrigger>
                  <TabsTrigger value="lessons">
                    Horário ({detailQuery.data.schedules.length})
                  </TabsTrigger>
                  <TabsTrigger value="versions">
                    Versões ({detailQuery.data.versions.length})
                  </TabsTrigger>
                  <TabsTrigger value="compare">Comparar Versões</TabsTrigger>
                </TabsList>

                <TabsContent value="diagnostic" className="space-y-4 pt-3">
                  <div>
                    <h4 className="mb-2 text-sm font-semibold">
                      Conflitos Detectados ({detailQuery.data.conflicts.length})
                    </h4>
                    {detailQuery.data.conflicts.length === 0 ? (
                      <p className="text-xs text-emerald-600 dark:text-emerald-400">
                        Nenhum conflito obrigatório detectado neste curso.
                      </p>
                    ) : (
                      <ul className="space-y-1.5 text-xs">
                        {detailQuery.data.conflicts.map((c, idx) => (
                          <li
                            key={`${c.schedule_id}-${idx}`}
                            className="rounded border border-destructive/30 bg-destructive/5 p-2 text-destructive"
                          >
                            <strong>{c.label}:</strong> {c.message}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h4 className="mb-2 text-sm font-semibold">
                      Atribuições Pendentes ({detailQuery.data.incomplete_assignments.length})
                    </h4>
                    {detailQuery.data.incomplete_assignments.length === 0 ? (
                      <p className="text-xs text-emerald-600 dark:text-emerald-400">
                        Todas as atribuições possuem docente e carga completa agendada.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-md border border-border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Turma</TableHead>
                              <TableHead>Disciplina</TableHead>
                              <TableHead>Docente</TableHead>
                              <TableHead className="text-right">Agendado</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {detailQuery.data.incomplete_assignments.map((a) => (
                              <TableRow key={a.assignment_id}>
                                <TableCell className="text-xs">{a.class_code}</TableCell>
                                <TableCell className="text-xs">{a.subject_name}</TableCell>
                                <TableCell className="text-xs">
                                  {a.missing_teacher ? (
                                    <span className="text-destructive">Sem docente</span>
                                  ) : (
                                    a.teacher_name
                                  )}
                                </TableCell>
                                <TableCell className="text-right text-xs tabular-nums">
                                  {a.scheduled_lessons}/{a.weekly_lessons}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="lessons" className="pt-3">
                  <div className="max-h-96 overflow-auto rounded-md border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Turma</TableHead>
                          <TableHead>Dia</TableHead>
                          <TableHead>Hora</TableHead>
                          <TableHead>Disciplina</TableHead>
                          <TableHead>Docente</TableHead>
                          <TableHead>Sala</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {detailQuery.data.schedules.map((s, idx) => (
                          <TableRow key={`${s.schedule_id ?? idx}`}>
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
                </TabsContent>

                <TabsContent value="versions" className="pt-3">
                  {detailQuery.data.versions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Ainda não existem versões gravadas para este curso. A primeira versão é criada na submissão para validação.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-md border border-border">
                      <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Versão</TableHead>
                          <TableHead>Estado</TableHead>
                          <TableHead>Aulas</TableHead>
                          <TableHead>Responsável</TableHead>
                          <TableHead>Data</TableHead>
                          <TableHead>Resumo</TableHead>
                          <TableHead className="text-right">Restaurar</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {detailQuery.data.versions.map((v) => (
                          <TableRow key={v.id}>
                            <TableCell className="font-mono text-xs font-semibold">
                              v{v.version_number}
                            </TableCell>
                            <TableCell>
                              <Badge variant={statusBadgeVariant(v.status)}>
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
                            <TableCell className="text-xs text-muted-foreground">
                              {v.change_summary}
                            </TableCell>
                            <TableCell className="text-right">
                              {(user?.role === 'admin' || user?.role === 'director') && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={
                                    detailQuery.data.status !== 'draft' &&
                                    detailQuery.data.status !== 'archived'
                                  }
                                  title={
                                    detailQuery.data.status !== 'draft' &&
                                    detailQuery.data.status !== 'archived'
                                      ? 'Reabra o horário para rascunho antes de restaurar'
                                      : 'Restaurar esta versão para rascunho'
                                  }
                                  onClick={() => {
                                    setRestoreTarget(v);
                                    setRestoreReason('');
                                  }}
                                >
                                  <History className="h-3.5 w-3.5" />
                                  Restaurar
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="compare" className="space-y-4 pt-3">
                  {detailVersions.length < 2 ? (
                    <p className="text-xs text-muted-foreground">
                      São necessárias pelo menos duas versões registadas para efectuar comparação.
                    </p>
                  ) : (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <Label className="mb-1 block text-xs">Versão Base</Label>
                          <Select value={compareBaseId} onValueChange={setCompareBaseId}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {detailVersions.map((v) => (
                                <SelectItem key={v.id} value={String(v.id)}>
                                  v{v.version_number} · {v.status_label} ({v.lessons_count} aulas)
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label className="mb-1 block text-xs">Versão Comparada</Label>
                          <Select value={compareTargetId} onValueChange={setCompareTargetId}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {detailVersions.map((v) => (
                                <SelectItem key={v.id} value={String(v.id)}>
                                  v{v.version_number} · {v.status_label} ({v.lessons_count} aulas)
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {compareBaseId === compareTargetId ? (
                        <p className="text-xs text-muted-foreground">
                          Seleccione duas versões distintas para comparar as diferenças.
                        </p>
                      ) : compareQuery.isLoading ? (
                        <LoadingState rows={3} />
                      ) : compareQuery.data ? (
                        <div className="space-y-3 text-xs">
                          <div className="flex flex-wrap gap-3 rounded border border-border bg-muted/30 p-3 tabular-nums">
                            <span className="flex items-center gap-1">
                              <GitCompareArrows className="h-3.5 w-3.5 text-primary" />
                              Adicionadas: <strong>{compareQuery.data.summary.added_count}</strong>
                            </span>
                            <span>
                              Removidas: <strong>{compareQuery.data.summary.removed_count}</strong>
                            </span>
                            <span>
                              Alteradas: <strong>{compareQuery.data.summary.changed_count}</strong>
                            </span>
                            <span>
                              Sem alteração:{' '}
                              <strong>{compareQuery.data.summary.unchanged_count}</strong>
                            </span>
                          </div>

                          {compareQuery.data.changed.length > 0 && (
                            <div>
                              <h5 className="mb-1 font-semibold">Aulas Alteradas</h5>
                              <ul className="space-y-1">
                                {compareQuery.data.changed.map((ch, idx) => (
                                  <li
                                    key={idx}
                                    className="rounded border border-border p-2"
                                  >
                                    <strong>
                                      {ch.class_code} · {ch.subject_name}:
                                    </strong>{' '}
                                    {ch.changes.join(' | ')}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      ) : null}
                    </>
                  )}
                </TabsContent>
              </Tabs>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Diálogo de Confirmação de Transição */}
      <Dialog
        open={transitionDialog.open}
        onOpenChange={(open) =>
          !transitionSubmitting && setTransitionDialog((prev) => ({ ...prev, open }))
        }
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{transitionDialog.action?.label}</DialogTitle>
            <DialogDescription>
              Curso:{' '}
              <strong>
                {transitionDialog.item?.course_code} · {transitionDialog.item?.course_name}
              </strong>{' '}
              — esta acção ficará registada no histórico de versões e auditoria.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {transitionError && (
              <Alert variant="destructive">
                <AlertDescription className="text-xs">{transitionError}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="transition-notes">
                Observações / Justificativa{' '}
                {transitionDialog.action?.requires_notes ? '(Obrigatório)' : '(Opcional)'}
              </Label>
              <Textarea
                id="transition-notes"
                rows={3}
                value={transitionNotes}
                onChange={(e) => setTransitionNotes(e.target.value)}
                placeholder={
                  transitionDialog.action?.requires_notes
                    ? 'Descreva o motivo ou as correcções solicitadas...'
                    : 'Observações adicionais sobre esta etapa...'
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              disabled={transitionSubmitting}
              onClick={() => setTransitionDialog({ open: false, item: null, action: null })}
            >
              Cancelar
            </Button>
            <Button
              variant={
                transitionDialog.action?.variant === 'destructive' ? 'destructive' : 'default'
              }
              disabled={transitionSubmitting}
              onClick={() => void handleConfirmTransition()}
            >
              {transitionSubmitting ? 'A processar...' : 'Confirmar Tramitação'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo de Restauração Controlada */}
      <Dialog
        open={Boolean(restoreTarget)}
        onOpenChange={(open) => !restoreSubmitting && !open && setRestoreTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restaurar Versão v{restoreTarget?.version_number}</DialogTitle>
            <DialogDescription>
              As aulas da versão v{restoreTarget?.version_number} serão revalidadas e carregadas para um novo rascunho. As versões anteriores permanecerão imutáveis e será necessário submeter e aprovar novamente.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="restore-reason">Motivo da Restauração (Opcional)</Label>
            <Textarea
              id="restore-reason"
              rows={3}
              value={restoreReason}
              onChange={(e) => setRestoreReason(e.target.value)}
              placeholder="Ex.: Regressar à distribuição aprovada antes dos ajustes da sala B2..."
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
            <Button disabled={restoreSubmitting} onClick={() => void handleConfirmRestore()}>
              {restoreSubmitting ? 'A restaurar...' : 'Confirmar Restauração'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
