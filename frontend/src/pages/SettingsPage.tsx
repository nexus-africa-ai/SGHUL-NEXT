import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Save, Settings } from 'lucide-react';
import { toast } from 'sonner';
import { ErrorState, LoadingState } from '@/components/shared/StateFeedback';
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
import { ApiClientError } from '@/lib/http';
import {
  institutionSettingsSchema,
  type InstitutionSettingsFormValues,
} from '@/lib/validation';
import { settingsService } from '@/services/academic.service';

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const settingsQuery = useQuery({
    queryKey: ['institution-settings'],
    queryFn: ({ signal }) => settingsService.get(signal),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<InstitutionSettingsFormValues>({
    resolver: zodResolver(institutionSettingsSchema),
    defaultValues: {
      institution_name: 'Universidade Licungo',
      system_name: 'SGHUL Next Generation',
      slogan: '',
      academic_year_default: '2027',
      lesson_duration_minutes: 90,
      min_break_minutes: 15,
      public_teacher_search_enabled: false,
    },
  });

  useEffect(() => {
    if (!settingsQuery.data) return;
    reset(settingsQuery.data);
  }, [settingsQuery.data, reset]);

  const onSubmit = async (values: InstitutionSettingsFormValues) => {
    setServerError(null);
    try {
      const updated = await settingsService.update({
        ...values,
        public_teacher_search_enabled: Boolean(values.public_teacher_search_enabled),
      });
      reset(updated);
      await queryClient.invalidateQueries({ queryKey: ['institution-settings'] });
      await queryClient.invalidateQueries({ queryKey: ['public-settings'] });
      toast.success('Parâmetros institucionais guardados com sucesso.');
    } catch (err) {
      if (err instanceof ApiClientError) {
        const firstFieldErr = Object.values(err.fieldErrors).flat()[0];
        setServerError(firstFieldErr ?? err.message);
      } else {
        setServerError('Não foi possível guardar as configurações.');
      }
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Configurações Institucionais
        </h1>
        <p className="text-sm text-muted-foreground">
          Identidade oficial da instituição e regras globais de duração dos períodos lectivos.
        </p>
      </div>

      {settingsQuery.isLoading ? (
        <LoadingState rows={5} />
      ) : settingsQuery.isError ? (
        <ErrorState
          message={
            settingsQuery.error instanceof Error
              ? settingsQuery.error.message
              : 'Não foi possível carregar as configurações.'
          }
          onRetry={() => settingsQuery.refetch()}
        />
      ) : (
        <Card className="max-w-3xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Settings className="h-4 w-4 text-primary" />
              Parâmetros Gerais do SGHUL
            </CardTitle>
            <CardDescription>
              Estes parâmetros orientam os cabeçalhos oficiais, exportações e a duração mínima validada ao criar períodos horários.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
              {serverError && (
                <div className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{serverError}</span>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="set-inst">Nome da Instituição</Label>
                  <Input id="set-inst" {...register('institution_name')} />
                  {errors.institution_name && (
                    <p className="text-xs text-destructive">
                      {errors.institution_name.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="set-sys">Nome do Sistema</Label>
                  <Input id="set-sys" {...register('system_name')} />
                  {errors.system_name && (
                    <p className="text-xs text-destructive">{errors.system_name.message}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-slogan">Lema Institucional</Label>
                <Input id="set-slogan" {...register('slogan')} />
                {errors.slogan && (
                  <p className="text-xs text-destructive">{errors.slogan.message}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="set-year">Ano Lectivo Padrão</Label>
                  <Input id="set-year" {...register('academic_year_default')} />
                  {errors.academic_year_default && (
                    <p className="text-xs text-destructive">
                      {errors.academic_year_default.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="set-dur">Duração mínima da aula (min)</Label>
                  <Input
                    id="set-dur"
                    type="number"
                    min={30}
                    max={180}
                    {...register('lesson_duration_minutes', { valueAsNumber: true })}
                  />
                  {errors.lesson_duration_minutes && (
                    <p className="text-xs text-destructive">
                      {errors.lesson_duration_minutes.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="set-break">Intervalo mínimo (min)</Label>
                  <Input
                    id="set-break"
                    type="number"
                    min={0}
                    max={60}
                    {...register('min_break_minutes', { valueAsNumber: true })}
                  />
                  {errors.min_break_minutes && (
                    <p className="text-xs text-destructive">
                      {errors.min_break_minutes.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-md border border-border bg-muted/30 p-3.5">
                <input
                  id="set-public-teacher"
                  type="checkbox"
                  className="mt-1 h-4 w-4 rounded border-input accent-primary"
                  {...register('public_teacher_search_enabled')}
                />
                <div className="space-y-0.5">
                  <Label htmlFor="set-public-teacher" className="cursor-pointer font-medium">
                    Permitir pesquisa por docente no Portal Público
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Quando activado, estudantes e visitantes podem filtrar horários publicados pelo nome do docente sem autenticação.
                  </p>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  type="submit"
                  disabled={isSubmitting || !isDirty}
                  className="gap-2"
                >
                  <Save className="h-4 w-4" />
                  {isSubmitting ? 'A guardar...' : 'Guardar parâmetros'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
