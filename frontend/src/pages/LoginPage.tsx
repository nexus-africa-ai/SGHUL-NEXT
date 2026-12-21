import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LockKeyhole, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { PublicLayout } from '@/components/layout/PublicLayout';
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
import { useAuth } from '@/contexts/AuthContext';
import { ApiClientError } from '@/lib/http';
import { loginSchema, type LoginFormValues } from '@/lib/validation';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);

  const from =
    (location.state as { from?: string } | null)?.from ?? '/app';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await login(values);
      toast.success('Sessão iniciada com sucesso.');
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível concluir a autenticação.');
      }
    }
  };

  return (
    <PublicLayout>
      <section className="relative isolate flex min-h-[calc(100vh-9rem)] items-center justify-center overflow-hidden px-4 py-12 sm:px-6 lg:py-16">
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-primary/5 blur-3xl" />
          <div className="absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-primary/5 blur-3xl" />
        </div>

        <div className="mx-auto grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1fr_420px] lg:gap-16">
          <div className="hidden space-y-6 lg:block">
            <div className="flex items-center gap-5">
              <img
                src="/assets/brand/unilicungo-brasao.jpg"
                alt="Brasão oficial da Universidade Licungo"
                className="h-24 w-24 shrink-0 rounded-xl bg-white p-2 object-contain shadow-sm ring-1 ring-border"
                loading="eager"
              />
              <div className="space-y-1">
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">
                  Universidade Licungo
                </p>
                <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
                  SGHUL
                </h1>
                <p className="text-sm text-muted-foreground">
                  Next Generation
                </p>
              </div>
            </div>

            <div className="max-w-lg space-y-3">
              <h2 className="font-display text-4xl font-bold leading-tight tracking-tight text-foreground">
                Gestão inteligente de horários académicos.
              </h2>
              <p className="text-base leading-relaxed text-muted-foreground">
                Uma plataforma institucional para organizar, gerir,
                consultar e acompanhar os horários da Universidade Licungo.
              </p>
            </div>

            <div className="h-1 w-20 rounded-full bg-primary" />
            <p className="text-xs font-medium tracking-wide text-muted-foreground">
              GESTÃO ACADÉMICA · PLANEAMENTO · EFICIÊNCIA INSTITUCIONAL
            </p>
          </div>

          <div className="mx-auto w-full max-w-md">
            <div className="mb-6 flex flex-col items-center text-center lg:hidden">
              <div className="mb-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-border">
                <img
                  src="/assets/brand/unilicungo-brasao.jpg"
                  alt="Brasão oficial da Universidade Licungo"
                  className="h-20 w-20 object-contain"
                  loading="eager"
                />
              </div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                Universidade Licungo
              </p>
              <h1 className="mt-1 font-display text-xl font-bold tracking-tight">
                SGHUL Next Generation
              </h1>
            </div>

            <Card className="overflow-hidden border-border/80 shadow-xl shadow-black/5">
              <div className="h-1 w-full bg-primary" />
              <CardHeader className="space-y-3 px-6 pb-5 pt-7 sm:px-8">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <LockKeyhole className="h-5 w-5" />
                </div>
                <div className="space-y-1.5">
                  <CardTitle className="font-display text-2xl font-bold tracking-tight">
                    Acesso Institucional
                  </CardTitle>
                  <CardDescription className="text-sm leading-relaxed">
                    Administração, Direcção, Directores de Curso,
                    Chefes de Departamento, Registo Académico e Docentes.
                  </CardDescription>
                </div>
              </CardHeader>

              <CardContent className="px-6 pb-7 sm:px-8">
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
                  {serverError && (
                    <div className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{serverError}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="email">E-mail institucional</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="nome@unilicungo.ac.mz"
                      className="h-11"
                      {...register('email')}
                    />
                    {errors.email && (
                      <p className="text-xs text-destructive">{errors.email.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="password">Palavra-passe</Label>
                      <Link
                        to="/esqueci-senha"
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Esqueceu-se da palavra-passe?
                      </Link>
                    </div>
                    <Input
                      id="password"
                      type="password"
                      autoComplete="current-password"
                      className="h-11"
                      {...register('password')}
                    />
                    {errors.password && (
                      <p className="text-xs text-destructive">
                        {errors.password.message}
                      </p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    className="h-11 w-full font-semibold"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? 'A autenticar...' : 'Entrar no Sistema'}
                  </Button>

                  <div className="border-t border-border pt-4">
                    <p className="text-center text-xs leading-relaxed text-muted-foreground">
                      Autenticação segura através de sessão Laravel Sanctum
                      com cookies HttpOnly e protecção CSRF. As contas são
                      atribuídas exclusivamente pela administração.
                    </p>
                  </div>
                </form>
              </CardContent>
            </Card>

            <p className="mt-5 text-center text-xs text-muted-foreground">
              Universidade Licungo · Sistema de Gestão de Horários
            </p>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
