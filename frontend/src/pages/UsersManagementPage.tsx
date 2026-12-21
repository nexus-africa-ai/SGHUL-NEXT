import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  AlertCircle,
  KeyRound,
  LogOut,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { DataTablePagination } from '@/components/shared/DataTableControls';
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/StateFeedback';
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
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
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
  USER_ROLE_VALUES,
  adminResetPasswordSchema,
  createUserFormSchema,
  type AdminResetPasswordFormValues,
  type UserFormValues,
} from '@/lib/validation';
import { usersService } from '@/services/users.service';
import { USER_ROLE_LABELS, type User, type UserOptionsData, type UserRole } from '@/types/api';

const FILTER_ALL = '__all__';
const SELECT_NONE = '__none__';

function describeUserScope(u: User): string {
  const parts: string[] = [];
  if (u.course) parts.push(`Curso: ${u.course.code} · ${u.course.name}`);
  if (u.department) parts.push(`Departamento: ${u.department.name}`);
  if (u.teacher) parts.push(`Docente: ${u.teacher.code} · ${u.teacher.name}`);
  if (parts.length > 0) return parts.join(' | ');
  if (u.role === 'admin') return 'Global';
  if (u.role === 'secretaria') return 'Salas, períodos e semestres';
  if (u.role === 'direccao') return 'Leitura institucional';
  return 'Sem vínculo definido';
}

interface UserFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingUser: User | null;
  options: UserOptionsData | undefined;
  currentUserId: number | undefined;
  onSaved: () => Promise<void>;
}

function UserFormDialog({
  open,
  onOpenChange,
  editingUser,
  options,
  currentUserId,
  onSaved,
}: UserFormDialogProps) {
  const mode = editingUser ? 'edit' : 'create';
  const schema = useMemo(() => createUserFormSchema(mode), [mode]);
  const [serverError, setServerError] = useState<string | null>(null);
  const isSelf = Boolean(editingUser && currentUserId === editingUser.id);

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<UserFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      role: 'docente',
      is_active: true,
      course_id: null,
      department_id: null,
      teacher_id: null,
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    if (editingUser) {
      reset({
        name: editingUser.name,
        email: editingUser.email,
        password: '',
        role: editingUser.role,
        is_active: editingUser.is_active,
        course_id: editingUser.course_id,
        department_id: editingUser.department_id,
        teacher_id: editingUser.teacher_id,
      });
    } else {
      reset({
        name: '',
        email: '',
        password: '',
        role: 'docente',
        is_active: true,
        course_id: null,
        department_id: null,
        teacher_id: null,
      });
    }
  }, [open, editingUser, reset]);

  const selectedRole = watch('role');

  const handleRoleChange = (nextRole: UserRole) => {
    setValue('role', nextRole, { shouldValidate: true });
    if (nextRole !== 'director') setValue('course_id', null);
    if (nextRole !== 'chefe') setValue('department_id', null);
    if (!['docente', 'director', 'chefe'].includes(nextRole)) {
      setValue('teacher_id', null);
    }
  };

  const onSubmit = async (values: UserFormValues) => {
    setServerError(null);
    const courseId = values.role === 'director' ? (values.course_id ?? null) : null;
    const departmentId = values.role === 'chefe' ? (values.department_id ?? null) : null;
    const teacherId = ['docente', 'director', 'chefe'].includes(values.role)
      ? (values.teacher_id ?? null)
      : null;

    try {
      if (editingUser) {
        await usersService.update(editingUser.id, {
          name: values.name,
          email: values.email,
          ...(values.password?.trim() ? { password: values.password.trim() } : {}),
          role: values.role,
          is_active: values.is_active,
          course_id: courseId,
          department_id: departmentId,
          teacher_id: teacherId,
        });
        toast.success('Utilizador actualizado com sucesso.');
      } else {
        await usersService.create({
          name: values.name,
          email: values.email,
          password: values.password.trim(),
          role: values.role,
          is_active: values.is_active,
          course_id: courseId,
          department_id: departmentId,
          teacher_id: teacherId,
        });
        toast.success('Utilizador criado com sucesso.');
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível guardar os dados do utilizador.');
      }
    }
  };

  const showCourseField = selectedRole === 'director';
  const showDepartmentField = selectedRole === 'chefe';
  const showTeacherField = ['docente', 'director', 'chefe'].includes(selectedRole);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" />
            {editingUser ? 'Editar Utilizador' : 'Novo Utilizador Institucional'}
          </DialogTitle>
          <DialogDescription>
            {editingUser
              ? 'Actualize o perfil, vínculos institucionais ou estado da conta.'
              : 'As contas são criadas exclusivamente por administradores autorizados.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError && (
            <div className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="user-name">Nome completo</Label>
              <Input
                id="user-name"
                placeholder="Ex.: Prof. Doutor Manuel Chissano"
                {...register('name')}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-email">E-mail institucional</Label>
              <Input
                id="user-email"
                type="email"
                placeholder="nome@unilicungo.ac.mz"
                {...register('email')}
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-password">
                {editingUser ? 'Nova palavra-passe (opcional)' : 'Palavra-passe inicial'}
              </Label>
              <Input
                id="user-password"
                type="password"
                autoComplete="new-password"
                placeholder={editingUser ? 'Deixe vazio para manter' : 'Mínimo 8 caracteres'}
                {...register('password')}
              />
              {errors.password && (
                <p className="text-xs text-destructive">{errors.password.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Perfil institucional</Label>
              <Controller
                control={control}
                name="role"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(val) => handleRoleChange(val as UserRole)}
                    disabled={isSelf}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccione o perfil" />
                    </SelectTrigger>
                    <SelectContent>
                      {USER_ROLE_VALUES.map((roleKey) => (
                        <SelectItem key={roleKey} value={roleKey}>
                          {USER_ROLE_LABELS[roleKey]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {isSelf && (
                <p className="text-xs text-muted-foreground">
                  Não pode alterar o seu próprio perfil de administrador.
                </p>
              )}
              {errors.role && (
                <p className="text-xs text-destructive">{errors.role.message}</p>
              )}
            </div>

            <div className="flex items-center justify-between rounded-md border border-border px-3 py-2.5">
              <div className="space-y-0.5">
                <Label htmlFor="user-active-switch">Conta activa</Label>
                <p className="text-xs text-muted-foreground">
                  Contas inactivas perdem acesso imediato.
                </p>
              </div>
              <Controller
                control={control}
                name="is_active"
                render={({ field }) => (
                  <Switch
                    id="user-active-switch"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={isSelf}
                  />
                )}
              />
            </div>
          </div>

          {showCourseField && (
            <div className="space-y-1.5">
              <Label>Curso associado (Director de Curso)</Label>
              <Controller
                control={control}
                name="course_id"
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : SELECT_NONE}
                    onValueChange={(val) =>
                      field.onChange(val === SELECT_NONE ? null : Number(val))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccione o curso" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SELECT_NONE}>Seleccione um curso...</SelectItem>
                      {(options?.courses ?? []).map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.code} · {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.course_id && (
                <p className="text-xs text-destructive">{errors.course_id.message}</p>
              )}
            </div>
          )}

          {showDepartmentField && (
            <div className="space-y-1.5">
              <Label>Departamento associado (Chefe de Departamento)</Label>
              <Controller
                control={control}
                name="department_id"
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : SELECT_NONE}
                    onValueChange={(val) =>
                      field.onChange(val === SELECT_NONE ? null : Number(val))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccione o departamento" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SELECT_NONE}>
                        Seleccione um departamento...
                      </SelectItem>
                      {(options?.departments ?? []).map((d) => (
                        <SelectItem key={d.id} value={String(d.id)}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.department_id && (
                <p className="text-xs text-destructive">
                  {errors.department_id.message}
                </p>
              )}
            </div>
          )}

          {showTeacherField && (
            <div className="space-y-1.5">
              <Label>
                Ficha de docente{' '}
                {selectedRole === 'docente' ? '(obrigatória)' : '(opcional)'}
              </Label>
              <Controller
                control={control}
                name="teacher_id"
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : SELECT_NONE}
                    onValueChange={(val) =>
                      field.onChange(val === SELECT_NONE ? null : Number(val))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccione o docente" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SELECT_NONE}>Nenhum docente vinculado</SelectItem>
                      {(options?.teachers ?? []).map((t) => (
                        <SelectItem key={t.id} value={String(t.id)}>
                          {t.code} · {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.teacher_id && (
                <p className="text-xs text-destructive">{errors.teacher_id.message}</p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? 'A guardar...'
                : editingUser
                  ? 'Guardar Alterações'
                  : 'Criar Utilizador'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface AdminResetPasswordDialogProps {
  target: User | null;
  onOpenChange: (open: boolean) => void;
}

function AdminResetPasswordDialog({
  target,
  onOpenChange,
}: AdminResetPasswordDialogProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AdminResetPasswordFormValues>({
    resolver: zodResolver(adminResetPasswordSchema),
    defaultValues: { password: '', password_confirmation: '' },
  });

  useEffect(() => {
    if (target) {
      setServerError(null);
      reset({ password: '', password_confirmation: '' });
    }
  }, [target, reset]);

  const onSubmit = async (values: AdminResetPasswordFormValues) => {
    if (!target) return;
    setServerError(null);
    try {
      await usersService.resetPassword(target.id, values);
      toast.success(
        `Palavra-passe de ${target.name} redefinida e sessões anteriores encerradas.`
      );
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível redefinir a palavra-passe.');
      }
    }
  };

  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            Redefinir Palavra-passe
          </DialogTitle>
          <DialogDescription>
            Definir nova palavra-passe para{' '}
            <span className="font-medium text-foreground">{target?.name}</span>.
            Todas as sessões activas desta conta serão encerradas.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError && (
            <div className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="admin-reset-pwd">Nova palavra-passe</Label>
            <Input
              id="admin-reset-pwd"
              type="password"
              autoComplete="new-password"
              {...register('password')}
            />
            {errors.password && (
              <p className="text-xs text-destructive">{errors.password.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-reset-pwd-confirm">
              Confirmar nova palavra-passe
            </Label>
            <Input
              id="admin-reset-pwd-confirm"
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

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'A redefinir...' : 'Confirmar Redefinição'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UsersManagementPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>(FILTER_ALL);
  const [statusFilter, setStatusFilter] = useState<string>(FILTER_ALL);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: 'toggle' | 'revoke' | 'delete';
    user: User;
  } | null>(null);

  const usersQuery = useQuery({
    queryKey: ['users', { search, roleFilter, statusFilter, page }],
    queryFn: ({ signal }) =>
      usersService.list(
        {
          search: search.trim() || undefined,
          role: roleFilter === FILTER_ALL ? undefined : roleFilter,
          is_active: statusFilter === FILTER_ALL ? undefined : statusFilter,
          page,
          per_page: 15,
        },
        signal
      ),
    placeholderData: keepPreviousData,
  });

  const optionsQuery = useQuery({
    queryKey: ['users', 'options'],
    queryFn: ({ signal }) => usersService.options(signal),
  });

  const invalidateUsers = async () => {
    await queryClient.invalidateQueries({ queryKey: ['users'] });
  };

  const confirmMutation = useMutation({
    mutationFn: async (payload: {
      type: 'toggle' | 'revoke' | 'delete';
      user: User;
    }) => {
      if (payload.type === 'toggle') {
        await usersService.toggleActive(payload.user.id, !payload.user.is_active);
        return payload.user.is_active
          ? 'Conta desactivada e sessões encerradas.'
          : 'Conta activada com sucesso.';
      }
      if (payload.type === 'revoke') {
        await usersService.revokeSessions(payload.user.id);
        return 'Todas as sessões do utilizador foram encerradas.';
      }
      await usersService.remove(payload.user.id);
      return 'Utilizador eliminado com sucesso.';
    },
    onSuccess: async (msg) => {
      toast.success(msg);
      setConfirmAction(null);
      await invalidateUsers();
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : 'Não foi possível concluir a operação.'
      );
    },
  });

  const rows = usersQuery.data?.data ?? [];
  const meta = usersQuery.data?.meta;

  const openCreate = () => {
    setEditingUser(null);
    setFormOpen(true);
  };

  const openEdit = (target: User) => {
    setEditingUser(target);
    setFormOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Gestão de Utilizadores
          </h1>
          <p className="text-sm text-muted-foreground">
            Crie contas, atribua perfis institucionais, vincule cursos, departamentos ou
            docentes e controle o estado de acesso.
          </p>
        </div>

        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Novo Utilizador
        </Button>
      </div>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Directório de Contas</CardTitle>
              <CardDescription className="tabular-nums">
                {meta
                  ? `${meta.total} utilizador(es) registado(s)`
                  : 'Listagem sincronizada com a base de dados MySQL'}
              </CardDescription>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Pesquisar por nome ou e-mail..."
                className="pl-9"
              />
            </div>

            <Select
              value={roleFilter}
              onValueChange={(val) => {
                setRoleFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Filtrar por perfil" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={FILTER_ALL}>Todos os perfis</SelectItem>
                {USER_ROLE_VALUES.map((roleKey) => (
                  <SelectItem key={roleKey} value={roleKey}>
                    {USER_ROLE_LABELS[roleKey]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Filtrar por estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={FILTER_ALL}>Todos os estados</SelectItem>
                <SelectItem value="true">Apenas activas</SelectItem>
                <SelectItem value="false">Apenas inactivas</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {usersQuery.isLoading && <LoadingState rows={5} heightClass="h-10" />}

          {usersQuery.isError && (
            <ErrorState
              message={
                usersQuery.error instanceof ApiClientError
                  ? usersQuery.error.message
                  : 'Não foi possível carregar os utilizadores a partir do servidor Laravel.'
              }
              onRetry={() => usersQuery.refetch()}
              isRetrying={usersQuery.isFetching}
            />
          )}

          {!usersQuery.isLoading && !usersQuery.isError && rows.length === 0 && (
            <EmptyState
              title="Nenhum utilizador encontrado"
              description="Ajuste a pesquisa ou os filtros acima, ou crie uma nova conta institucional."
            />
          )}

          {!usersQuery.isLoading && !usersQuery.isError && rows.length > 0 && (
            <>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Utilizador</TableHead>
                      <TableHead>Perfil</TableHead>
                      <TableHead>Âmbito / Vínculo</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Acções</TableHead>
                    </TableRow>
                  </TableHeader>
                <TableBody>
                  {rows.map((row) => {
                    const isSelf = currentUser?.id === row.id;
                    return (
                      <TableRow key={row.id}>
                        <TableCell>
                          <div className="font-medium text-foreground">
                            {row.name}
                            {isSelf && (
                              <span className="ml-2 text-xs font-normal text-muted-foreground">
                                · Você
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {row.email}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm font-medium">
                          {USER_ROLE_LABELS[row.role]}
                        </TableCell>
                        <TableCell className="max-w-xs text-xs text-muted-foreground">
                          {describeUserScope(row)}
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-2 text-xs font-medium">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                row.is_active ? 'bg-emerald-600' : 'bg-destructive'
                              }`}
                            />
                            {row.is_active ? 'Activa' : 'Inactiva'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Acções para ${row.name}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => openEdit(row)}>
                                <Pencil className="h-4 w-4" />
                                <span>Editar utilizador</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setResetTarget(row)}>
                                <KeyRound className="h-4 w-4" />
                                <span>Redefinir palavra-passe</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() =>
                                  setConfirmAction({ type: 'revoke', user: row })
                                }
                              >
                                <LogOut className="h-4 w-4" />
                                <span>Encerrar sessões</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={isSelf}
                                onSelect={() =>
                                  setConfirmAction({ type: 'toggle', user: row })
                                }
                              >
                                <Power className="h-4 w-4" />
                                <span>
                                  {row.is_active ? 'Desactivar conta' : 'Activar conta'}
                                </span>
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                disabled={isSelf}
                                className="text-destructive focus:text-destructive"
                                onSelect={() =>
                                  setConfirmAction({ type: 'delete', user: row })
                                }
                              >
                                <Trash2 className="h-4 w-4" />
                                <span>Eliminar conta</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              </div>

              {meta && (
                <DataTablePagination
                  currentPage={meta.current_page}
                  lastPage={meta.last_page}
                  total={meta.total}
                  onPageChange={setPage}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      <UserFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingUser={editingUser}
        options={optionsQuery.data}
        currentUserId={currentUser?.id}
        onSaved={invalidateUsers}
      />

      <AdminResetPasswordDialog
        target={resetTarget}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setResetTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmAction)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setConfirmAction(null);
        }}
        title={
          confirmAction?.type === 'delete'
            ? 'Eliminar Utilizador'
            : confirmAction?.type === 'revoke'
              ? 'Encerrar Sessões Activas'
              : confirmAction?.user.is_active
                ? 'Desactivar Conta'
                : 'Activar Conta'
        }
        description={
          confirmAction?.type === 'delete' ? (
            <>
              Confirma a eliminação permanente da conta de{' '}
              <span className="font-medium text-foreground">
                {confirmAction.user.name}
              </span>
              ? Esta acção fica registada na auditoria.
            </>
          ) : confirmAction?.type === 'revoke' ? (
            <>
              Todas as sessões activas de{' '}
              <span className="font-medium text-foreground">
                {confirmAction.user.name}
              </span>{' '}
              serão terminadas de imediato.
            </>
          ) : confirmAction?.type === 'toggle' ? (
            confirmAction.user.is_active ? (
              <>
                Ao desactivar{' '}
                <span className="font-medium text-foreground">
                  {confirmAction.user.name}
                </span>
                , o utilizador não poderá autenticar-se e todas as suas sessões serão
                encerradas imediatamente.
              </>
            ) : (
              <>
                Confirma a reactivação da conta de{' '}
                <span className="font-medium text-foreground">
                  {confirmAction.user.name}
                </span>
                ?
              </>
            )
          ) : (
            ''
          )
        }
        variant={
          confirmAction?.type === 'delete' ||
          (confirmAction?.type === 'toggle' && confirmAction.user.is_active)
            ? 'destructive'
            : 'default'
        }
        isPending={confirmMutation.isPending}
        onConfirm={() => confirmAction && confirmMutation.mutate(confirmAction)}
      />
    </div>
  );
}
