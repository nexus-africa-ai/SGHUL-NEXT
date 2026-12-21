import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '@/components/shared/StateFeedback';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { DashboardChartsData, UserRole } from '@/types/api';

const REGIME_COLORS = ['#173d61', '#3b82f6'];

const PUBLICATION_COLORS: Record<string, string> = {
  draft: '#64748b',
  in_validation: '#d97706',
  approved: '#2563eb',
  published: '#16a34a',
  archived: '#94a3b8',
};

function ChartTooltipStyle() {
  return {
    backgroundColor: 'var(--popover)',
    borderColor: 'var(--border)',
    borderRadius: '0.5rem',
    color: 'var(--popover-foreground)',
    fontSize: '12px',
  };
}

export function DashboardChartsSection({
  charts,
  role,
}: {
  charts: DashboardChartsData;
  role: UserRole;
}) {
  const hasDayData = charts.lessons_by_day.some((d) => d.lessons > 0);
  const hasRegimeData = charts.lessons_by_regime.some((r) => r.lessons > 0);
  const hasOccupancyData = charts.room_occupancy_by_type.some((r) => r.rooms > 0);
  const hasPublicationsData = charts.publications_by_status.some((p) => p.count > 0);

  const showRoomOccupancy = role !== 'docente';
  const showPublicationsChart = role !== 'docente';

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Distribuição Semanal de Aulas</CardTitle>
          <CardDescription>
            {role === 'docente'
              ? 'As suas aulas publicadas por dia da semana'
              : 'Total de aulas alocadas por dia da semana no semestre'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {hasDayData ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={charts.lessons_by_day}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--border)"
                  />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                    axisLine={{ stroke: 'var(--border)' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={ChartTooltipStyle()} />
                  <Bar
                    dataKey="lessons"
                    name="Aulas"
                    fill="var(--primary)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="Sem aulas alocadas neste semestre"
              description="Os blocos semanais serão apresentados assim que existirem aulas registadas na base de dados."
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Distribuição por Regime Lectivo</CardTitle>
          <CardDescription>
            Proporção de aulas entre os regimes laboral e pós-laboral
          </CardDescription>
        </CardHeader>
        <CardContent>
          {hasRegimeData ? (
            <div className="grid items-center gap-4 sm:grid-cols-5">
              <div className="h-56 sm:col-span-3">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={charts.lessons_by_regime}
                      dataKey="lessons"
                      nameKey="label"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {charts.lessons_by_regime.map((entry, idx) => (
                        <Cell
                          key={entry.regime}
                          fill={REGIME_COLORS[idx % REGIME_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={ChartTooltipStyle()} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-3 sm:col-span-2">
                {charts.lessons_by_regime.map((item, idx) => (
                  <div
                    key={item.regime}
                    className="flex items-center justify-between border-b border-border pb-2 text-sm last:border-0"
                  >
                    <span className="flex items-center gap-2 text-foreground">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-xs"
                        style={{
                          backgroundColor:
                            REGIME_COLORS[idx % REGIME_COLORS.length],
                        }}
                      />
                      {item.label}
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      {item.lessons}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState
              title="Sem distribuição por regime"
              description="Nenhuma aula associada a períodos laborais ou pós-laborais para o semestre seleccionado."
            />
          )}
        </CardContent>
      </Card>

      {showRoomOccupancy && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Ocupação das Salas por Tipologia</CardTitle>
            <CardDescription>
              Percentagem de blocos ocupados face à capacidade disponível por tipo de sala
            </CardDescription>
          </CardHeader>
          <CardContent>
            {hasOccupancyData ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={charts.room_occupancy_by_type}
                    margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="var(--border)"
                    />
                    <XAxis
                      dataKey="type"
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                      axisLine={{ stroke: 'var(--border)' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      unit="%"
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={ChartTooltipStyle()}
                      formatter={(value) => [`${value ?? 0}%`, 'Ocupação']}
                    />
                    <Bar
                      dataKey="occupancy_rate"
                      name="Ocupação"
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={46}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                title="Sem dados de ocupação de salas"
                description="Registe salas e períodos horários no sistema para calcular a taxa de ocupação."
              />
            )}
          </CardContent>
        </Card>
      )}

      {showPublicationsChart && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Estado das Publicações</CardTitle>
            <CardDescription>
              Contagem de cursos por etapa do fluxo de validação e publicação
            </CardDescription>
          </CardHeader>
          <CardContent>
            {hasPublicationsData ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={charts.publications_by_status}
                    margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="var(--border)"
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                      axisLine={{ stroke: 'var(--border)' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={ChartTooltipStyle()} />
                    <Bar dataKey="count" name="Cursos" radius={[4, 4, 0, 0]} maxBarSize={42}>
                      {charts.publications_by_status.map((entry) => (
                        <Cell
                          key={entry.status}
                          fill={PUBLICATION_COLORS[entry.status] ?? 'var(--primary)'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                title="Sem publicações registadas no semestre"
                description="As etapas de rascunho, validação, aprovação e publicação aparecerão aqui automaticamente."
              />
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
