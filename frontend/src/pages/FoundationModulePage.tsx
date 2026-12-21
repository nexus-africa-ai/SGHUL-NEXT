import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { NavItem } from '@/config/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { USER_ROLE_LABELS } from '@/types/api';

export function FoundationModulePage({ module }: { module: NavItem }) {
  const { user } = useAuth();
  const Icon = module.icon;

  const userScope = user?.course
    ? `Curso vinculado: ${user.course.code} · ${user.course.name}`
    : user?.department
      ? `Departamento vinculado: ${user.department.name}`
      : user?.teacher
        ? `Docente vinculado: ${user.teacher.code} · ${user.teacher.name}`
        : user
          ? `Âmbito institucional (${USER_ROLE_LABELS[user.role]})`
          : 'Autenticado';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border bg-card text-primary">
            <Icon className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">
              {module.phase} · {userScope}
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
              {module.label}
            </h1>
            <p className="max-w-2xl text-sm text-muted-foreground">
              {module.description}
            </p>
          </div>
        </div>

        <Button asChild variant="outline" size="sm" className="gap-2 shrink-0">
          <Link to="/app">
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar ao Dashboard</span>
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Contratos REST Associados</CardTitle>
            <CardDescription>
              Rotas Laravel 13 versionadas definidas no OpenAPI 3.1 para implementação
              na {module.phase}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {module.apiEndpoints.map((endpoint) => (
              <div
                key={endpoint}
                className="rounded-md border border-border bg-muted/40 px-3 py-2 font-mono text-xs text-foreground"
              >
                {endpoint}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Perfis Autorizados (RBAC)</CardTitle>
            <CardDescription>
              Acesso validado por Middleware e Policies no servidor Laravel
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm text-foreground">
              {module.roles.map((role) => (
                <li key={role} className="flex items-center gap-2">
                  <span className="text-muted-foreground">·</span>
                  <span>{USER_ROLE_LABELS[role]}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
