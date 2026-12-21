import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { InstitutionalReportData } from '@/types/api';

interface ReportChartProps {
  report: InstitutionalReportData;
}

export function ReportChart({ report }: ReportChartProps) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <BarChart3 className="h-4 w-4 text-primary" />
          Visualização Analítica — {report.title}
        </CardTitle>
        <CardDescription>
          {report.semester_label} · {report.scope_label}
        </CardDescription>
      </CardHeader>

      <CardContent className="h-72 pt-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={report.chart_data}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />

            <XAxis
              dataKey="label"
              tick={{ fontSize: 11 }}
              interval={0}
              angle={report.chart_data.length > 7 ? -20 : 0}
              textAnchor={report.chart_data.length > 7 ? 'end' : 'middle'}
              height={report.chart_data.length > 7 ? 56 : 30}
            />

            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />

            <Tooltip />

            <Bar
              dataKey="value"
              fill="#1b4965"
              radius={[4, 4, 0, 0]}
              name="Principal"
            />

            {report.chart_data.some((d) => typeof d.secondary === 'number') && (
              <Bar
                dataKey="secondary"
                fill="#5fa8d3"
                radius={[4, 4, 0, 0]}
                name="Secundário"
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}