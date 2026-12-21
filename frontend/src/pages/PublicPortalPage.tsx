import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  FileDown,
  FileSpreadsheet,
  Search,
  ServerCrash,
} from 'lucide-react';
import { toast } from 'sonner';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { AcademicCalendarBoard } from '@/components/schedules/AcademicCalendarBoard';
import { EmptyState, LoadingState } from '@/components/shared/StateFeedback';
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
import { ApiClientError } from '@/lib/http';
import { systemService } from '@/services/system.service';
import { REGIME_LABELS } from '@/types/api';

const FILTER_ALL = '__all__';

export function PublicPortalPage() {
  const [academicYear, setAcademicYear] = useState<string>(FILTER_ALL);
  const [semesterId, setSemesterId] = useState<string>('');
  const [courseId, setCourseId] = useState<string>(FILTER_ALL);
  const [yearLevel, setYearLevel] = useState<string>(FILTER_ALL);
  const [classId, setClassId] = useState<string>(FILTER_ALL);
  const [regime, setRegime] = useState<string>(FILTER_ALL);
  const [teacherId, setTeacherId] = useState<string>(FILTER_ALL);
  const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null);

  const healthQuery = useQuery({
    queryKey: ['public', 'health'],
    queryFn: ({ signal }) => systemService.health(signal),
    retry: false,
  });

  const optionsQuery = useQuery({
    queryKey: ['public', 'options', semesterId, courseId],
    enabled: healthQuery.isSuccess,
    queryFn: ({ signal }) =>
      systemService.publicOptions(
        {
          semester_id: semesterId || undefined,
          course_id: courseId !== FILTER_ALL ? courseId : undefined,
        },
        signal
      ),
    retry: false,
  });

  const options = optionsQuery.data;

  const filteredSemesters = useMemo(() => {
    const all = options?.semesters ?? [];
    if (academicYear === FILTER_ALL) return all;
    return all.filter((s) => s.academic_year === academicYear);
  }, [options?.semesters, academicYear]);

  useEffect(() => {
    if (!options) return;
    if (!semesterId && options.active_semester_id) {
      setSemesterId(String(options.active_semester_id));
      return;
    }
    if (
      filteredSemesters.length > 0 &&
      !filteredSemesters.some((s) => String(s.id) === semesterId)
    ) {
      setSemesterId(String(filteredSemesters[0].id));
    }
  }, [options, semesterId, filteredSemesters]);

  const filteredClasses = useMemo(() => {
    const all = options?.classes ?? [];
    return all.filter((cls) => {
      if (courseId !== FILTER_ALL && String(cls.course_id) !== courseId) return false;
      if (yearLevel !== FILTER_ALL && String(cls.year) !== yearLevel) return false;
      if (regime !== FILTER_ALL && cls.regime !== regime) return false;
      return true;
    });
  }, [options?.classes, courseId, yearLevel, regime]);

  const availableYears = useMemo(() => {
    const selectedCourse = (options?.courses ?? []).find((c) => String(c.id) === courseId);
    const maxYears = selectedCourse?.duration_years ?? 5;
    return Array.from({ length: maxYears }, (_, idx) => idx + 1);
  }, [options?.courses, courseId]);

  const activeFilters = useMemo(
    () => ({
      semester_id: semesterId || undefined,
      academic_year: academicYear !== FILTER_ALL ? academicYear : undefined,
      course_id: courseId !== FILTER_ALL ? courseId : undefined,
      year: yearLevel !== FILTER_ALL ? yearLevel : undefined,
      academic_class_id: classId !== FILTER_ALL ? classId : undefined,
      regime: regime !== FILTER_ALL ? regime : undefined,
      teacher_id:
        options?.public_teacher_search_enabled && teacherId !== FILTER_ALL
          ? teacherId
          : undefined,
    }),
    [
      semesterId,
      academicYear,
      courseId,
      yearLevel,
      classId,
      regime,
      teacherId,
      options?.public_teacher_search_enabled,
    ]
  );

  const schedulesQuery = useQuery({
    queryKey: ['public', 'schedules', activeFilters],
    enabled: healthQuery.isSuccess && Boolean(semesterId),
    queryFn: ({ signal }) => systemService.publicSchedules(activeFilters, signal),
    retry: false,
  });

  const handleExport = async (format: 'pdf' | 'xlsx') => {
    setExporting(format);
    try {
      await systemService.downloadPublicSchedule(format, activeFilters);
      toast.success(`Horário exportado em ${format.toUpperCase()}.`);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : 'Não foi possível exportar o horário público.'
      );
    } finally {
      setExporting(null);
    }
  };

  const lessons = schedulesQuery.data?.schedules ?? [];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {/* Cabeçalho Compacto do Portal Público */}
        <section className="flex flex-col gap-4 border-b border-border pb-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-primary">
              Universidade Licungo · Portal Académico Oficial
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Consulta Pública de Horários
            </h1>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Pesquisa rápida por curso, turma, ano curricular, regime e semestre, apresentando exclusivamente horários oficialmente publicados.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              disabled={exporting !== null || lessons.length === 0}
              onClick={() => void handleExport('pdf')}
            >
              <FileDown className="h-4 w-4" />
              {exporting === 'pdf' ? 'A gerar PDF...' : 'Exportar PDF'}
            </Button>
            <Button
              variant="outline"
              disabled={exporting !== null || lessons.length === 0}
              onClick={() => void handleExport('xlsx')}
            >
              <FileSpreadsheet className="h-4 w-4" />
              {exporting === 'xlsx' ? 'A gerar Excel...' : 'Exportar Excel'}
            </Button>
            <Button asChild>
              <Link to="/login">
                <span>Área Reservada</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </section>

        {healthQuery.isError ? (
          <Card>
            <CardContent className="flex items-start gap-3 py-6">
              <ServerCrash className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-foreground">
                  Backend Laravel externo não alcançável neste ambiente
                </p>
                <p className="text-xs text-muted-foreground">
                  Inicie a API Laravel (<span className="font-mono">php artisan serve</span>) e confirme{' '}
                  <span className="font-mono">VITE_API_BASE_URL</span> para consultar e exportar os horários reais publicados na base de dados MySQL.
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Filtros de Pesquisa Pública */}
            <Card>
              <CardHeader className="pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Search className="h-4 w-4 text-primary" />
                      Filtrar Horários Publicados
                    </CardTitle>
                    <CardDescription>
                      Seleccione os parâmetros pretendidos para visualizar a grelha semanal e exportar.
                    </CardDescription>
                  </div>
                  {schedulesQuery.data?.version_label && (
                    <Badge variant="secondary" className="tabular-nums">
                      {schedulesQuery.data.version_label}
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <div className="space-y-1">
                  <Label className="text-xs">Ano Lectivo</Label>
                  <Select
                    value={academicYear}
                    onValueChange={(val) => {
                      setAcademicYear(val);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={FILTER_ALL}>Todos os anos</SelectItem>
                      {(options?.academic_years ?? []).map((yr) => (
                        <SelectItem key={yr} value={yr}>
                          {yr}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Semestre</Label>
                  <Select value={semesterId} onValueChange={setSemesterId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredSemesters.map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>
                          {s.name} {s.is_active ? '(Activo)' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1 lg:col-span-2">
                  <Label className="text-xs">Curso</Label>
                  <Select
                    value={courseId}
                    onValueChange={(val) => {
                      setCourseId(val);
                      setClassId(FILTER_ALL);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={FILTER_ALL}>Todos os cursos publicados</SelectItem>
                      {(options?.courses ?? []).map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.code} · {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Ano Curricular</Label>
                  <Select
                    value={yearLevel}
                    onValueChange={(val) => {
                      setYearLevel(val);
                      setClassId(FILTER_ALL);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={FILTER_ALL}>Todos</SelectItem>
                      {availableYears.map((y) => (
                        <SelectItem key={y} value={String(y)}>
                          {y}.º Ano
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Regime</Label>
                  <Select
                    value={regime}
                    onValueChange={(val) => {
                      setRegime(val);
                      setClassId(FILTER_ALL);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={FILTER_ALL}>Todos</SelectItem>
                      <SelectItem value="laboral">{REGIME_LABELS.laboral}</SelectItem>
                      <SelectItem value="pos-laboral">{REGIME_LABELS['pos-laboral']}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Turma</Label>
                  <Select value={classId} onValueChange={setClassId}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={FILTER_ALL}>Todas as turmas</SelectItem>
                      {filteredClasses.map((cls) => (
                        <SelectItem key={cls.id} value={String(cls.id)}>
                          {cls.code} · {cls.year}.º Ano ({REGIME_LABELS[cls.regime]})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {options?.public_teacher_search_enabled && (
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Docente (Pesquisa Autorizada)</Label>
                    <Select value={teacherId} onValueChange={setTeacherId}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={FILTER_ALL}>Todos os docentes</SelectItem>
                        {(options.teachers ?? []).map((t) => (
                          <SelectItem key={t.id} value={String(t.id)}>
                            {t.name} ({t.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Grelha Pública */}
            {optionsQuery.isLoading || schedulesQuery.isLoading ? (
              <LoadingState rows={6} heightClass="h-14" />
            ) : (options?.semesters ?? []).length === 0 ? (
              <EmptyState
                title="Ainda não existem horários publicados"
                description="Assim que a Direcção e os Directores de Curso publicarem os horários do semestre, estes ficarão disponíveis aqui para consulta e exportação."
              />
            ) : (
              <AcademicCalendarBoard
                lessons={lessons}
                periods={schedulesQuery.data?.periods ?? []}
                regimeFilter={regime}
                viewContext={classId !== FILTER_ALL ? 'class' : 'course'}
                editable={false}
                emptyTitle="Sem aulas publicadas para estes filtros"
                emptyDescription="Experimente seleccionar outra turma, curso ou regime."
              />
            )}
          </>
        )}
      </div>
    </PublicLayout>
  );
}
