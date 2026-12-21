import { lazy, Suspense, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
const DashboardChartsSection = lazy(() => import('@/components/dashboard/DashboardCharts').then((m) => ({ default: m.DashboardChartsSection })));
import { buildDashboardMetrics } from '@/components/dashboard/dashboardConfig';
import {
  DataTablePagination,
  DataTableToolbar,
} from '@/components/shared/DataTableControls';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/shared/StateFeedback';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
import { getAuthorizedNavItems } from '@/config/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { ApiClientError } from '@/lib/http';
import { dashboardService } from '@/services/dashboard.service';
import {
  DAYS_OF_WEEK,
  PUBLICATION_STATUS_LABELS,
  REGIME_LABELS,
  USER_ROLE_LABELS,
} from '@/types/api';

const PAGE_SIZE = 5;
const FILTER_ALL = '__all__';

export function DashboardPage() {
  const { user } = useAuth();
  const [selectedSemesterId, setSelectedSemesterId] = useState<number | null>(null);
  const [tableSearch, setTableSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(FILTER_ALL);
  const [page, setPage] = useState(1);

  const summaryQuery = useQuery({
    queryKey: ['dashboard', 'summary', selectedSemesterId],
    queryFn: ({ signal }) => dashboardService.summary(selectedSemesterId, signal),
  });

  const chartsQuery = useQuery({
    queryKey: ['dashboard', 'charts', selectedSemesterId],
    queryFn: ({ signal }) => dashboardService.charts(selectedSemesterId, signal),
  });

  const authorizedModules = useMemo(
    () => getAuthorizedNavItems(user).filter((item) => item.path !== '/app').slice(0, 6),
    [user]
  );

  const summary = summaryQuery.data;
  const metrics = useMemo(() => {
    if (!summary) return [];
    return buildDashboardMetrics(summary.role, summary.kpis);
  }, [summary]);

  const filteredPublications = useMemo(() => {
    const list = summary?.recent_publications ?? [];
    const term = tableSearch.trim().toLowerCase();
    return list.filter((pub) => {
      const matchesStatus =
        statusFilter === FILTER_ALL || pub.status === statusFilter;
      const matchesSearch =
        !term ||
        pub.course_name.toLowerCase().includes(term) ||
        pub.course_code.toLowerCase().includes(term) ||
        pub.semester_name.toLowerCase().includes(term);
      return matchesStatus && matchesSearch;
    });
  }, [summary?.recent_publications, tableSearch, statusFilter]);

  const filteredLessons = useMemo(() => {
    const list = summary?.upcoming_lessons ?? [];
    const term = tableSearch.trim().toLowerCase();
    return list.filter((lesson) => {
      if (!term) return true;
      return (
        lesson.subject_name.toLowerCase().includes(term) ||
        lesson.class_code.toLowerCase().includes(term) ||
        lesson.room_code.toLowerCase().includes(term)
      );
    });
  }, [summary?.upcoming_lessons, tableSearch]);

  const totalTableItems =
    summary?.role === 'docente'
      ? filteredLessons.length
      : filteredPublications.length;
  const totalPages = Math.max(1, Math.ceil(totalTableItems / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const paginatedPublications = filteredPublications.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );
  const paginatedLessons = filteredLessons.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleRefresh = () => {
    void Promise.all([summaryQuery.refetch(), chartsQuery.refetch()]);
  };

  if (!user) return null;

  return (
    <div className="space-y-6">
      {/* Cabeçalho contextual do Dashboard */}
      <div className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">
            {USER_ROLE_LABELS[user.role]}
            {summary?.scope.label ? ` · ${summary.scope.label}` : ''}
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Painel Institucional
          </h1>
          <p className="text-sm text-muted-foreground">
            Indicadores académicos e estado dos horários sincronizados em tempo real com
            a base de dados MySQL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {summary && summary.semesters.length > 0 && (
            <div className="w-56">
              <Select
                value={String(
                  selectedSemesterId ??
                    summary.active_semester?.id ??
                    summary.semesters[0].id
                )}
                onValueChange={(val) => {
                  setSelectedSemesterId(Number(val));
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Seleccionar semestre">
                  <SelectValue placeholder="Semestre lectivo" />
                </SelectTrigger>
                <SelectContent>
                  {summary.semesters.map((sem) => (
                    <SelectItem key={sem.id} value={String(sem.id)}>
                      {sem.name}
                      {sem.is_active ? ' (Activo)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={summaryQuery.isFetching || chartsQuery.isFetching}
            className="gap-2"
          >
            <RefreshCw
              className={`h-4 w-4 ${
                summaryQuery.isFetching || chartsQuery.isFetching ? 'animate-spin' : ''
              }`}
            />
            <span>Actualizar</span>
          </Button>
        </div>
      </div>

      {/* Estado de erro global */}
      {summaryQuery.isError && (
        <ErrorState
          title="Indicadores indisponíveis"
          message={
            summaryQuery.error instanceof ApiClientError
              ? summaryQuery.error.message
              : 'Não foi possível obter os indicadores reais do servidor Laravel.'
          }
          onRetry={handleRefresh}
          isRetrying={summaryQuery.isFetching}
        />
      )}

      {/* Carregamento inicial */}
      {summaryQuery.isLoading && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <LoadingState rows={1} heightClass="h-28" />
            <LoadingState rows={1} heightClass="h-28" />
            <LoadingState rows={1} heightClass="h-28" />
            <LoadingState rows={1} heightClass="h-28" />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <LoadingState rows={1} heightClass="h-72" />
            <LoadingState rows={1} heightClass="h-72" />
          </div>
        </div>
      )}

      {/* Cartões de indicadores adaptados ao perfil */}
      {summary && (
        <>
          <section aria-label="Indicadores principais">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {metrics.map((metric) => (
                <Card key={metric.id}>
                  <CardHeader className="space-y-1 pb-2">
                    <CardDescription className="text-xs font-medium">
                      {metric.label}
                    </CardDescription>
                    <CardTitle
                      className={`font-display text-2xl font-bold tracking-tight tabular-nums ${
                        metric.tone === 'success'
                          ? 'text-success'
                          : metric.tone === 'warning'
                            ? 'text-warning'
                            : 'text-foreground'
                      }`}
                    >
                      {metric.value}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xs text-muted-foreground">{metric.helper}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          {/* Gráficos Recharts */}
          {chartsQuery.isLoading && (
            <div className="grid gap-6 lg:grid-cols-2">
              <LoadingState rows={1} heightClass="h-72" />
              <LoadingState rows={1} heightClass="h-72" />
            </div>
          )}

          {chartsQuery.isError && (
            <ErrorState
              title="Erro ao carregar gráficos estatísticos"
              message={
                chartsQuery.error instanceof ApiClientError
                  ? chartsQuery.error.message
                  : 'Não foi possível obter as séries estatísticas do servidor Laravel.'
              }
              onRetry={() => chartsQuery.refetch()}
              isRetrying={chartsQuery.isFetching}
            />
          )}

          {chartsQuery.data && (
            <Suspense fallback={<LoadingState rows={1} heightClass="h-72" />}>
              <DashboardChartsSection
                charts={chartsQuery.data}
                role={summary.role}
              />
            </Suspense>
          )}

          {/* Tabela operacional pesquisável e paginada */}
          <Card>
            <CardHeader className="space-y-4">
              <div>
                <CardTitle className="text-base">
                  {summary.role === 'docente'
                    ? 'As Minhas Aulas Publicadas'
                    : 'Situação das Publicações de Horários'}
                </CardTitle>
                <CardDescription>
                  {summary.role === 'docente'
                    ? 'Aulas confirmadas em horários oficialmente publicados para o semestre seleccionado.'
                    : 'Acompanhamento de cursos no fluxo de elaboração, validação e publicação.'}
                </CardDescription>
              </div>

              <DataTableToolbar
                searchValue={tableSearch}
                onSearchChange={(val) => {
                  setTableSearch(val);
                  setPage(1);
                }}
                searchPlaceholder={
                  summary.role === 'docente'
                    ? 'Pesquisar disciplina, turma ou sala...'
                    : 'Pesquisar curso ou semestre...'
                }
                filters={
                  summary.role !== 'docente' && summary.role !== 'secretaria' ? (
                    <div className="w-48">
                      <Select
                        value={statusFilter}
                        onValueChange={(val) => {
                          setStatusFilter(val);
                          setPage(1);
                        }}
                      >
                        <SelectTrigger aria-label="Filtrar estado da publicação">
                          <SelectValue placeholder="Todos os estados" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={FILTER_ALL}>Todos os estados</SelectItem>
                          {Object.entries(PUBLICATION_STATUS_LABELS).map(
                            ([key, label]) => (
                              <SelectItem key={key} value={key}>
                                {label}
                              </SelectItem>
                            )
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : undefined
                }
              />
            </CardHeader>

            <CardContent className="space-y-4">
              {summary.role === 'docente' ? (
                paginatedLessons.length > 0 ? (
                  <>
                    <div className="overflow-x-auto rounded-md border border-border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Dia</TableHead>
                            <TableHead>Horário</TableHead>
                            <TableHead>Disciplina</TableHead>
                            <TableHead>Turma</TableHead>
                            <TableHead>Sala</TableHead>
                            <TableHead>Regime</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {paginatedLessons.map((lesson) => (
                            <TableRow key={lesson.id}>
                              <TableCell className="font-medium">
                                {DAYS_OF_WEEK[lesson.day_of_week] ?? '—'}
                              </TableCell>
                              <TableCell className="font-mono text-xs tabular-nums">
                                {lesson.start_time.slice(0, 5)} -{' '}
                                {lesson.end_time.slice(0, 5)}
                              </TableCell>
                              <TableCell>{lesson.subject_name}</TableCell>
                              <TableCell className="font-mono text-xs">
                                {lesson.class_code}
                              </TableCell>
                              <TableCell className="font-mono text-xs">
                                {lesson.room_code}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                {REGIME_LABELS[lesson.regime]}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    <DataTablePagination
                      currentPage={safePage}
                      lastPage={totalPages}
                      total={filteredLessons.length}
                      onPageChange={setPage}
                    />
                  </>
                ) : (
                  <EmptyState
                    title="Sem aulas publicadas para este filtro"
                    description="Quando o seu horário for oficialmente publicado pelo Director de Curso, as suas aulas aparecerão aqui."
                    action={
                      <Button asChild variant="outline" size="sm">
                        <Link to="/app/disponibilidade">
                          Gerir Disponibilidade Docente
                        </Link>
                      </Button>
                    }
                  />
                )
              ) : paginatedPublications.length > 0 ? (
                <>
                  <div className="overflow-x-auto rounded-md border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Código</TableHead>
                          <TableHead>Curso</TableHead>
                          <TableHead>Semestre</TableHead>
                          <TableHead>Estado</TableHead>
                          <TableHead className="text-right">Actualização</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paginatedPublications.map((pub) => (
                          <TableRow key={pub.id}>
                            <TableCell className="font-mono text-xs">
                              {pub.course_code}
                            </TableCell>
                            <TableCell className="font-medium">
                              {pub.course_name}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {pub.semester_name}
                            </TableCell>
                            <TableCell className="text-xs font-medium">
                              {PUBLICATION_STATUS_LABELS[pub.status]}
                            </TableCell>
                            <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                              {pub.updated_at
                                ? new Intl.DateTimeFormat('pt-MZ', {
                                    dateStyle: 'short',
                                    timeStyle: 'short',
                                  }).format(new Date(pub.updated_at))
                                : '—'}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <DataTablePagination
                    currentPage={safePage}
                    lastPage={totalPages}
                    total={filteredPublications.length}
                    onPageChange={setPage}
                  />
                </>
              ) : (
                <EmptyState
                  title="Sem publicações encontradas"
                  description="Não existem registos de publicação correspondentes aos filtros seleccionados."
                />
              )}
            </CardContent>
          </Card>

          {/* Acessos rápidos autorizados para o perfil */}
          {authorizedModules.length > 0 && (
            <section className="space-y-3" aria-label="Módulos autorizados">
              <h2 className="font-display text-base font-semibold text-foreground">
                Acessos Rápidos do Perfil
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {authorizedModules.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      className="group flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/60 hover:bg-muted/30"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-primary">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {item.label}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {item.phase}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
