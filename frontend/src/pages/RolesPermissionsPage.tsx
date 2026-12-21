import { useQuery } from '@tanstack/react-query';
import { AlertCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { ApiClientError } from '@/lib/http';
import { rolesService } from '@/services/users.service';

const SCOPE_LABELS: Record<string, string> = {
  global: 'Global (toda a instituição)',
  course: 'Curso vinculado',
  department: 'Departamento vinculado',
  teacher: 'Próprio docente',
  global_academic_ops: 'Salas, períodos e semestres',
  institutional_readonly: 'Leitura institucional global',
  public: 'Portal público (apenas publicados)',
};

const PERMISSION_LABELS: Record<string, string> = {
  'dashboard.view': 'Consultar painel de indicadores',
  'users.manage': 'Gerir utilizadores e contas',
  'roles.view': 'Consultar matriz de perfis e permissões',
  'departments.manage': 'Gerir departamentos',
  'courses.manage': 'Gerir cursos',
  'teachers.manage': 'Gerir todos os docentes',
  'teachers.manage_own_department': 'Gerir docentes do seu departamento',
  'subjects.manage': 'Gerir todas as disciplinas',
  'subjects.manage_own_department': 'Gerir disciplinas do seu departamento',
  'classes.manage': 'Gerir todas as turmas',
  'classes.manage_own_course': 'Gerir turmas do seu curso',
  'rooms.manage': 'Gerir salas e laboratórios',
  'periods.manage': 'Gerir períodos horários',
  'semesters.manage': 'Gerir semestres lectivos',
  'assignments.view': 'Consultar todas as atribuições',
  'assignments.view_own_course': 'Consultar atribuições do seu curso',
  'assignments.view_own_department': 'Consultar atribuições do seu departamento',
  'assignments.plan': 'Planear disciplinas das turmas',
  'assignments.plan_own_course': 'Planear disciplinas das turmas do seu curso',
  'assignments.assign_teacher': 'Afectar docentes às atribuições',
  'assignments.assign_teacher_own_department': 'Afectar docentes do seu departamento',
  'availability.manage': 'Gerir disponibilidade de docentes',
  'availability.manage_self': 'Gerir a própria disponibilidade',
  'availability.manage_own_department': 'Gerir disponibilidade dos docentes do departamento',
  'schedules.view_all': 'Consultar todos os horários',
  'schedules.view_published': 'Consultar horários publicados',
  'schedules.view_own_published': 'Consultar os próprios horários publicados',
  'schedules.view_drafts': 'Consultar rascunhos de horários',
  'schedules.view_drafts_own_course': 'Consultar rascunhos do seu curso',
  'schedules.view_drafts_own_department': 'Consultar rascunhos do seu departamento',
  'schedules.manage': 'Editar e alocar aulas nos horários',
  'schedules.manage_own_course': 'Editar e alocar aulas no seu curso',
  'schedules.generate': 'Executar geração automática de horários',
  'schedules.generate_own_course': 'Gerar horários automaticamente para o seu curso',
  'schedules.publish': 'Submeter, aprovar e publicar horários',
  'schedules.publish_own_course': 'Submeter e publicar horários do seu curso',
  'publications.view': 'Consultar estado de publicações',
  'reports.view': 'Consultar relatórios institucionais',
  'reports.view_own_course': 'Consultar relatórios do seu curso',
  'reports.view_own_department': 'Consultar relatórios do seu departamento',
  'reports.export': 'Exportar relatórios (PDF/XLSX)',
  'reports.export_own_course': 'Exportar relatórios do seu curso',
  'reports.export_own_department': 'Exportar relatórios do seu departamento',
  'audit.view': 'Consultar registos de auditoria',
  'settings.manage': 'Gerir configurações institucionais',
  'public.schedules.view': 'Consultar horários publicados no portal',
  'public.schedules.export': 'Exportar horários publicados no portal',
};

export function RolesPermissionsPage() {
  const { user } = useAuth();

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['roles', 'matrix'],
    queryFn: ({ signal }) => rolesService.matrix(signal),
  });

  const roleEntries = data ? Object.entries(data) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Perfis e Permissões
          </h1>
          <p className="text-sm text-muted-foreground">
            Matriz institucional de controlo de acesso por perfil (RBAC) e regras de
            isolamento por curso e departamento obtida directamente do servidor Laravel.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          className="gap-2"
        >
          <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
          Actualizar matriz
        </Button>
      </div>

      {isLoading && (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx}>
              <CardHeader className="space-y-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-full" />
              </CardHeader>
              <CardContent className="space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-4/5" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {isError && (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-6">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {error instanceof ApiClientError
                  ? error.message
                  : 'Não foi possível obter a matriz de perfis do servidor Laravel.'}
              </span>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      )}

      {!isLoading && !isError && roleEntries.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {roleEntries.map(([roleKey, role]) => {
            const isCurrentRole = user?.role === roleKey;
            return (
              <Card
                key={roleKey}
                className={isCurrentRole ? 'border-primary/70' : undefined}
              >
                <CardHeader className="space-y-1.5 pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <ShieldCheck className="h-4 w-4 text-primary" />
                      <span>{role.label}</span>
                    </CardTitle>
                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
                      {role.permissions.length} permissões
                    </span>
                  </div>
                  <CardDescription className="text-xs">
                    Âmbito: <span className="font-medium text-foreground">{SCOPE_LABELS[role.scope] ?? role.scope}</span>
                    {isCurrentRole && ' · O seu perfil actual'}
                  </CardDescription>
                  <p className="pt-1 text-sm text-muted-foreground">
                    {role.description}
                  </p>
                </CardHeader>
                <CardContent className="border-t border-border pt-3">
                  <ul className="grid gap-1.5 sm:grid-cols-2">
                    {role.permissions.map((perm) => (
                      <li
                        key={perm}
                        className="flex items-start gap-2 text-xs text-foreground"
                        title={perm}
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                        <span>{PERMISSION_LABELS[perm] ?? perm}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
