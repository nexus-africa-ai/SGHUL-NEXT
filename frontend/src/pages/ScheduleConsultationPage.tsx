import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  DoorOpen,
  FileClock,
  FileDown,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { AcademicCalendarBoard } from '@/components/schedules/AcademicCalendarBoard';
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { ApiClientError } from '@/lib/http';
import { reportsService } from '@/services/reports.service';
import { schedulesService } from '@/services/schedules.service';
import {
  REGIME_LABELS,
  type ScheduleConsultationView,
} from '@/types/api';

const FILTER_ALL = '__all__';

const VIEW_TABS: Array<{
  value: ScheduleConsultationView;
  label: string;
  icon: typeof Layers;
}> = [
  { value: 'class', label: 'Por Turma', icon: Layers },
  { value: 'teacher', label: 'Por Docente', icon: UserCheck },
  { value: 'room', label: 'Por Sala', icon: DoorOpen },
  { value: 'course', label: 'Por Curso', icon: GraduationCap },
  { value: 'general', label: 'Vista Geral', icon: Building2 },
];

export function ScheduleConsultationPage() {
  const { user } = useAuth();
  const isTeacherOnly = user?.role === 'docente';

  const [semesterId, setSemesterId] = useState<string>('');
  const [view, setView] = useState<ScheduleConsultationView>(
    isTeacherOnly ? 'teacher' : 'class'
  );
  const [targetId, setTargetId] = useState<string>(
    isTeacherOnly && user?.teacher_id ? String(user.teacher_id) : ''
  );
  const [regimeFilter, setRegimeFilter] = useState<string>(FILTER_ALL);
  const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null);

  const optionsQuery = useQuery({
    queryKey: ['consultation-options', semesterId],
    queryFn: ({ signal }) =>
      schedulesService.options(
        {
          semester_id: semesterId || undefined,
          published_only:
            user?.role === 'secretaria' || user?.role === 'direccao' || isTeacherOnly,
        },
        signal
      ),
  });

  useEffect(() => {
    if (!semesterId && optionsQuery.data?.active_semester_id) {
      setSemesterId(String(optionsQuery.data.active_semester_id));
    }
  }, [optionsQuery.data, semesterId]);

  useEffect(() => {
    if (isTeacherOnly) {
      setView('teacher');
      if (user?.teacher_id) {
        setTargetId(String(user.teacher_id));
      }
    }
  }, [isTeacherOnly, user?.teacher_id]);

  // Seleccionar automaticamente o primeiro alvo disponível ao mudar de vista
  const targetOptions = useMemo(() => {
    const opts = optionsQuery.data;
    if (!opts) return [];
    switch (view) {
      case 'class':
        return opts.classes.map((c) => ({
          id: String(c.id),
          label: `${c.code} · ${c.course?.code ?? ''} (${REGIME_LABELS[c.regime]})`,
        }));
      case 'teacher':
        return opts.teachers.map((t) => ({
          id: String(t.id),
          label: `${t.name} (${t.code})`,
        }));
      case 'room':
        return opts.rooms.map((r) => ({
          id: String(r.id),
          label: `${r.code} · ${r.type} (${r.capacity} lug.)`,
        }));
      case 'course':
        return opts.courses.map((c) => ({
          id: String(c.id),
          label: `${c.code} · ${c.name}`,
        }));
      default:
        return [];
    }
  }, [optionsQuery.data, view]);

  useEffect(() => {
    if (isTeacherOnly || view === 'general') return;
    if (targetOptions.length === 0) {
      setTargetId('');
      return;
    }
    const exists = targetOptions.some((o) => o.id === targetId);
    if (!exists) {
      setTargetId(targetOptions[0].id);
    }
  }, [isTeacherOnly, view, targetOptions, targetId]);

  const gridQuery = useQuery({
    queryKey: ['schedule-grid', semesterId, view, targetId, regimeFilter],
    enabled: Boolean(semesterId) && (view === 'general' || Boolean(targetId) || isTeacherOnly),
    queryFn: ({ signal }) =>
      schedulesService.grid(
        {
          semester_id: semesterId,
          view,
          target_id: view !== 'general' && targetId ? targetId : undefined,
          regime: regimeFilter !== FILTER_ALL ? regimeFilter : undefined,
        },
        signal
      ),
  });

  if (optionsQuery.isLoading) {
    return <LoadingState rows={6} heightClass="h-14" />;
  }

  if (optionsQuery.isError) {
    return (
      <ErrorState
        message={
          optionsQuery.error instanceof ApiClientError
            ? optionsQuery.error.message
            : 'Não foi possível carregar os filtros da consulta.'
        }
        onRetry={() => void optionsQuery.refetch()}
      />
    );
  }

  const options = optionsQuery.data;
  const lessons = gridQuery.data?.schedules ?? [];
  const publishedCount = lessons.filter((l) => l.is_published).length;
  const draftCount = lessons.length - publishedCount;

  const handleExport = async (format: 'pdf' | 'xlsx') => {
    setExporting(format);
    try {
      await reportsService.exportScheduleGrid(format, {
        semester_id: semesterId || undefined,
        view,
        target_id: view !== 'general' && targetId ? targetId : undefined,
        regime: regimeFilter !== FILTER_ALL ? regimeFilter : undefined,
      });
      toast.success(`Horário exportado em ${format.toUpperCase()}.`);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : 'Erro ao exportar horário.'
      );
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Consulta de Horários
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Visualização institucional por turma, docente, sala, curso ou vista geral conforme as regras de visibilidade do perfil.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
            {publishedCount} publicada(s)
          </Badge>
          {draftCount > 0 && (
            <Badge variant="outline" className="gap-1">
              <FileClock className="h-3.5 w-3.5 text-amber-600" />
              {draftCount} em rascunho
            </Badge>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={exporting !== null || lessons.length === 0}
            onClick={() => void handleExport('pdf')}
          >
            <FileDown className="h-3.5 w-3.5" />
            PDF
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={exporting !== null || lessons.length === 0}
            onClick={() => void handleExport('xlsx')}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel
          </Button>
        </div>
      </div>

      {isTeacherOnly && (
        <Alert>
          <CalendarDays className="h-4 w-4" />
          <AlertDescription className="text-xs">
            Vista dedicada ao Docente: são apresentados os seus horários publicados no semestre seleccionado.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Critérios de Consulta</CardTitle>
          <CardDescription>
            Alterne entre vistas semanais e diárias para inspeccionar a distribuição lectiva.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!isTeacherOnly && (
            <div className="flex flex-wrap gap-2">
              {VIEW_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = view === tab.value;
                return (
                  <Button
                    key={tab.value}
                    type="button"
                    size="sm"
                    variant={active ? 'default' : 'outline'}
                    onClick={() => setView(tab.value)}
                    className="gap-1.5"
                  >
                    <Icon className="h-4 w-4" />
                    {tab.label}
                  </Button>
                );
              })}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Semestre Lectivo</Label>
              <Select value={semesterId} onValueChange={setSemesterId}>
                <SelectTrigger>
                  <SelectValue placeholder="Seleccione o semestre" />
                </SelectTrigger>
                <SelectContent>
                  {(options?.semesters ?? []).map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name} {s.is_active ? '(Activo)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {view !== 'general' && (
              <div className="space-y-1.5">
                <Label>
                  {VIEW_TABS.find((t) => t.value === view)?.label.replace('Por ', '') ?? 'Elemento'}
                </Label>
                <Select
                  value={targetId}
                  onValueChange={setTargetId}
                  disabled={isTeacherOnly || targetOptions.length === 0}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccione..." />
                  </SelectTrigger>
                  <SelectContent>
                    {targetOptions.map((opt) => (
                      <SelectItem key={opt.id} value={opt.id}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Regime</Label>
              <Select value={regimeFilter} onValueChange={setRegimeFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={FILTER_ALL}>Todos os regimes</SelectItem>
                  <SelectItem value="laboral">Laboral</SelectItem>
                  <SelectItem value="pos-laboral">Pós-laboral</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {gridQuery.isLoading ? (
        <LoadingState rows={6} heightClass="h-14" />
      ) : gridQuery.isError ? (
        <ErrorState
          message={
            gridQuery.error instanceof ApiClientError
              ? gridQuery.error.message
              : 'Erro ao consultar a grelha horária.'
          }
          onRetry={() => void gridQuery.refetch()}
        />
      ) : targetOptions.length === 0 && view !== 'general' ? (
        <EmptyState
          title="Sem elementos disponíveis neste âmbito"
          description="Não existem horários publicados ou acessíveis ao seu perfil para os filtros escolhidos."
        />
      ) : (
        <AcademicCalendarBoard
          lessons={lessons}
          periods={gridQuery.data?.periods ?? options?.periods ?? []}
          regimeFilter={regimeFilter}
          viewContext={view}
          editable={false}
          emptyTitle="Sem aulas visíveis para esta selecção"
          emptyDescription="Verifique se existem aulas agendadas ou se o horário do curso já foi publicado."
        />
      )}
    </div>
  );
}
