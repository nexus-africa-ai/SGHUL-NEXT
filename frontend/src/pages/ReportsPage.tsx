import { lazy, Suspense, useEffect, useMemo, useState } from 'react';

const ReportChart = lazy(() => import('@/components/reports/ReportChart').then((m) => ({ default: m.ReportChart })));
import { useQuery } from '@tanstack/react-query';
import { FileDown, FileSpreadsheet, Filter } from 'lucide-react';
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
import { useAuth } from '@/contexts/AuthContext';
import { ApiClientError } from '@/lib/http';
import { REPORT_CATALOG, reportsService } from '@/services/reports.service';
import { schedulesService } from '@/services/schedules.service';
import type { InstitutionalReportType } from '@/types/api';

const FILTER_ALL = '__all__';

export function ReportsPage() {
  const { user } = useAuth();
  const isDirector = user?.role === 'director';

  const [reportType, setReportType] = useState<InstitutionalReportType>('schedules_by_course');
  const [semesterId, setSemesterId] = useState<string>('');
  const [courseId, setCourseId] = useState<string>(
    isDirector && user?.course_id ? String(user.course_id) : FILTER_ALL
  );
  const [regime, setRegime] = useState<string>(FILTER_ALL);
  const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null);

  const optionsQuery = useQuery({
    queryKey: ['reports-options', semesterId],
    queryFn: ({ signal }) =>
      schedulesService.options(
        {
          semester_id: semesterId || undefined,
          published_only: user?.role === 'secretaria',
        },
        signal
      ),
  });

  useEffect(() => {
    if (!semesterId && optionsQuery.data?.active_semester_id) {
      setSemesterId(String(optionsQuery.data.active_semester_id));
    }
  }, [optionsQuery.data, semesterId]);

  const activeFilters = useMemo(
    () => ({
      semester_id: semesterId || undefined,
      course_id: courseId !== FILTER_ALL ? courseId : undefined,
      regime: regime !== FILTER_ALL ? regime : undefined,
    }),
    [semesterId, courseId, regime]
  );

  const reportQuery = useQuery({
    queryKey: ['institutional-report', reportType, activeFilters],
    enabled: Boolean(semesterId),
    queryFn: ({ signal }) => reportsService.fetchReport(reportType, activeFilters, signal),
  });

  const handleExport = async (format: 'pdf' | 'xlsx') => {
    setExporting(format);
    try {
      await reportsService.exportReport(reportType, format, activeFilters);
      toast.success(`Relatório exportado em ${format.toUpperCase()}.`);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : 'Erro ao exportar o relatório.'
      );
    } finally {
      setExporting(null);
    }
  };

  const selectedMeta = REPORT_CATALOG.find((r) => r.type === reportType);
  const report = reportQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Relatórios Institucionais e Exportação
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Indicadores académicos, ocupação de recursos, carga horária e históricos oficiais com exportação directa para PDF e Excel.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={exporting !== null || reportQuery.isLoading || !report}
            onClick={() => void handleExport('pdf')}
          >
            <FileDown className="h-4 w-4" />
            {exporting === 'pdf' ? 'A gerar PDF...' : 'Exportar PDF'}
          </Button>
          <Button
            disabled={exporting !== null || reportQuery.isLoading || !report}
            onClick={() => void handleExport('xlsx')}
          >
            <FileSpreadsheet className="h-4 w-4" />
            {exporting === 'xlsx' ? 'A gerar Excel...' : 'Exportar Excel (.xlsx)'}
          </Button>
        </div>
      </div>

      {/* Selector de Relatório e Filtros */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <Filter className="h-4 w-4 text-primary" />
            Selecção de Relatório e Âmbito
          </CardTitle>
          <CardDescription>{selectedMeta?.description}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-4">
          <div className="space-y-1.5 md:col-span-2">
            <Label>Tipo de Relatório</Label>
            <Select
              value={reportType}
              onValueChange={(val) => setReportType(val as InstitutionalReportType)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REPORT_CATALOG.map((item) => (
                  <SelectItem key={item.type} value={item.type}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Semestre Lectivo</Label>
            <Select value={semesterId} onValueChange={setSemesterId}>
              <SelectTrigger>
                <SelectValue placeholder="Seleccione..." />
              </SelectTrigger>
              <SelectContent>
                {(optionsQuery.data?.semesters ?? []).map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {s.academic_year ? `${s.academic_year} · ` : ''}
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Curso</Label>
            <Select
              value={courseId}
              onValueChange={setCourseId}
              disabled={isDirector}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {!isDirector && <SelectItem value={FILTER_ALL}>Todos os cursos</SelectItem>}
                {(optionsQuery.data?.courses ?? []).map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.code} · {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Regime</Label>
            <Select value={regime} onValueChange={setRegime}>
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
        </CardContent>
      </Card>

      {reportQuery.isLoading ? (
        <LoadingState rows={6} />
      ) : reportQuery.isError ? (
        <ErrorState
          message={
            reportQuery.error instanceof ApiClientError
              ? reportQuery.error.message
              : 'Não foi possível gerar este relatório.'
          }
          onRetry={() => void reportQuery.refetch()}
        />
      ) : report ? (
        <div className="space-y-6">
          {/* KPIs do Relatório */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {report.kpis.map((kpi) => (
              <Card key={kpi.label}>
                <CardHeader className="pb-2">
                  <CardDescription>{kpi.label}</CardDescription>
                  <CardTitle className="text-2xl tabular-nums">{kpi.value}</CardTitle>
                </CardHeader>
              </Card>
            ))}
          </div>

          {/* Gráfico Analítico - carregamento sob demanda */}
          {report.chart_data.length > 0 && (
            <Suspense fallback={<LoadingState rows={1} heightClass="h-72" />}>
              <ReportChart report={report} />
            </Suspense>
          )}

          {/* Tabela de Dados */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Detalhe Tabular ({report.rows.length} registo(s))
              </CardTitle>
              <CardDescription>{report.subtitle}</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {report.rows.length === 0 ? (
                <EmptyState
                  title="Sem registos para apresentar"
                  description="Ajuste os filtros de semestre, curso ou regime para consultar os dados."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      {report.columns.map((col) => (
                        <TableHead key={col.key}>{col.label}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.rows.map((row, idx) => (
                      <TableRow key={idx}>
                        {report.columns.map((col) => (
                          <TableCell key={col.key} className="text-xs tabular-nums">
                            {row[col.key] ?? '-'}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
