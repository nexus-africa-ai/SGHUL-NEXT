import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  KeyRound,
  LogOut,
  MonitorSmartphone,
  Shield,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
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
import {
  updatePasswordSchema,
  type UpdatePasswordFormValues,
} from '@/lib/validation';
import { authService } from '@/services/auth.service';
import { USER_ROLE_LABELS } from '@/types/api';

function formatSessionTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-MZ', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export function AccountPage() {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UpdatePasswordFormValues>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: {
      current_password: '',
      password: '',
      password_confirmation: '',
    },
  });

  const sessionsQuery = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: ({ signal }) => authService.listSessions(signal),
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (sessionId: string) => authService.revokeSession(sessionId),
    onSuccess: async () => {
      toast.success('Sessão encerrada com sucesso.');
      await queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : 'Não foi possível encerrar a sessão.'
      );
    },
  });

  const revokeOthersMutation = useMutation({
    mutationFn: () => authService.revokeOtherSessions(),
    onSuccess: async () => {
      toast.success('Todas as outras sessões foram encerradas.');
      await queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : 'Não foi possível encerrar as outras sessões.'
      );
    },
  });

  const onPasswordSubmit = async (values: UpdatePasswordFormValues) => {
    setPasswordError(null);
    try {
      await authService.updatePassword(values);
      reset();
      toast.success('Palavra-passe actualizada com sucesso.');
      await Promise.all([
        refreshUser(),
        queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] }),
      ]);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setPasswordError(firstFieldErr ?? err.message);
      } else {
        setPasswordError('Não foi possível actualizar a palavra-passe.');
      }
    }
  };

  if (!user) return null;

  const sessions = sessionsQuery.data ?? [];
  const hasOtherSessions = sessions.some((s) => !s.is_current);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          A Minha Conta
        </h1>
        <p className="text-sm text-muted-foreground">
          Consulte os dados do seu perfil institucional, actualize a palavra-passe e
          gira as sessões activas no servidor.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="h-4 w-4 text-primary" />
              Identidade e Âmbito Institucional
            </CardTitle>
            <CardDescription>
              Dados atribuídos pela administração do sistema.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border text-sm">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Nome</dt>
                <dd className="font-medium text-foreground">{user.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">E-mail</dt>
                <dd className="font-medium text-foreground">{user.email}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Perfil</dt>
                <dd className="font-medium text-foreground">
                  {USER_ROLE_LABELS[user.role]}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Estado da conta</dt>
                <dd className="inline-flex items-center gap-2 font-medium text-foreground">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      user.is_active ? 'bg-emerald-600' : 'bg-destructive'
                    }`}
                  />
                  {user.is_active ? 'Activa' : 'Inactiva'}
                </dd>
              </div>
              {user.course && (
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-muted-foreground">Curso vinculado</dt>
                  <dd className="font-medium text-foreground">
                    {user.course.code} · {user.course.name}
                  </dd>
                </div>
              )}
              {user.department && (
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-muted-foreground">Departamento vinculado</dt>
                  <dd className="font-medium text-foreground">
                    {user.department.name}
                  </dd>
                </div>
              )}
              {user.teacher && (
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-muted-foreground">Docente vinculado</dt>
                  <dd className="font-medium text-foreground">
                    {user.teacher.code} · {user.teacher.name}
                  </dd>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-primary" />
              Alterar Palavra-passe
            </CardTitle>
            <CardDescription>
              A alteração encerra automaticamente outras sessões noutros dispositivos.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit(onPasswordSubmit)}
              className="space-y-4"
              noValidate
            >
              {passwordError && (
                <div className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{passwordError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="current_password">Palavra-passe actual</Label>
                <Input
                  id="current_password"
                  type="password"
                  autoComplete="current-password"
                  {...register('current_password')}
                />
                {errors.current_password && (
                  <p className="text-xs text-destructive">
                    {errors.current_password.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new_password">Nova palavra-passe</Label>
                <Input
                  id="new_password"
                  type="password"
                  autoComplete="new-password"
                  {...register('password')}
                />
                {errors.password && (
                  <p className="text-xs text-destructive">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm_new_password">
                  Confirmar nova palavra-passe
                </Label>
                <Input
                  id="confirm_new_password"
                  type="password"
                  autoComplete="new-password"
                  {...register('password_confirmation')}
                />
                {errors.password_confirmation && (
                  <p className="text-xs text-destructive">
                    {errors.password_confirmation.message}
                  </p>
                )}
              </div>

              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'A actualizar...' : 'Actualizar Palavra-passe'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <MonitorSmartphone className="h-4 w-4 text-primary" />
              Sessões Activas
            </CardTitle>
            <CardDescription>
              Sessões Laravel Sanctum associadas à sua conta em base de dados.
            </CardDescription>
          </div>
          {hasOtherSessions && (
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              disabled={revokeOthersMutation.isPending}
              onClick={() => revokeOthersMutation.mutate()}
            >
              <LogOut className="h-4 w-4" />
              Encerrar outras sessões
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {sessionsQuery.isLoading && (
            <div className="space-y-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          )}

          {sessionsQuery.isError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-4 text-sm">
              <span className="text-destructive">
                {sessionsQuery.error instanceof ApiClientError
                  ? sessionsQuery.error.message
                  : 'Não foi possível consultar as sessões activas.'}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => sessionsQuery.refetch()}
              >
                Tentar novamente
              </Button>
            </div>
          )}

          {!sessionsQuery.isLoading && !sessionsQuery.isError && sessions.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhuma sessão registada no servidor para esta conta.
            </p>
          )}

          {!sessionsQuery.isLoading && !sessionsQuery.isError && sessions.length > 0 && (
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Endereço IP</TableHead>
                    <TableHead>Dispositivo / Navegador</TableHead>
                    <TableHead>Última actividade</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Acção</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((session) => (
                    <TableRow key={session.id}>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {session.ip_address ?? 'Desconhecido'}
                      </TableCell>
                      <TableCell className="max-w-md truncate text-xs text-muted-foreground">
                        {session.user_agent ?? 'Agente não identificado'}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {formatSessionTimestamp(session.last_activity)}
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {session.is_current ? 'Sessão actual' : 'Activa'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={
                            session.is_current || revokeSessionMutation.isPending
                          }
                          onClick={() => revokeSessionMutation.mutate(session.id)}
                          title={
                            session.is_current
                              ? 'Use Terminar Sessão no menu do utilizador'
                              : 'Encerrar esta sessão'
                          }
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
