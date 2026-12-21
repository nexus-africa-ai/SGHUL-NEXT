import { z } from 'zod';
import type { Regime, RoomType, UserRole } from '@/types/api';

export const USER_ROLE_VALUES = [
  'admin',
  'director',
  'chefe',
  'docente',
  'secretaria',
  'direccao',
] as const satisfies readonly UserRole[];

export const REGIME_VALUES = ['laboral', 'pos-laboral'] as const satisfies readonly Regime[];

export const ROOM_TYPE_VALUES = [
  'Sala de aula',
  'Laboratório',
  'Anfiteatro',
] as const satisfies readonly RoomType[];

export const loginSchema = z.object({
  email: z.string().trim().email('Indique um endereço de e-mail institucional válido.'),
  password: z
    .string()
    .min(8, 'A palavra-passe deve ter pelo menos 8 caracteres.'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Indique um endereço de e-mail institucional válido.'),
});

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    email: z.string().trim().email('Indique o e-mail da conta.'),
    token: z.string().trim().min(6, 'Indique o código/token de recuperação.'),
    password: z
      .string()
      .min(8, 'A nova palavra-passe deve ter pelo menos 8 caracteres.'),
    password_confirmation: z
      .string()
      .min(8, 'Confirme a nova palavra-passe.'),
  })
  .refine((data) => data.password === data.password_confirmation, {
    message: 'A confirmação da palavra-passe não coincide.',
    path: ['password_confirmation'],
  });

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export const updatePasswordSchema = z
  .object({
    current_password: z
      .string()
      .min(1, 'Indique a palavra-passe actual.'),
    password: z
      .string()
      .min(8, 'A nova palavra-passe deve ter pelo menos 8 caracteres.'),
    password_confirmation: z
      .string()
      .min(8, 'Confirme a nova palavra-passe.'),
  })
  .refine((data) => data.password === data.password_confirmation, {
    message: 'A confirmação da palavra-passe não coincide.',
    path: ['password_confirmation'],
  });

export type UpdatePasswordFormValues = z.infer<typeof updatePasswordSchema>;

export const adminResetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'A nova palavra-passe deve ter pelo menos 8 caracteres.'),
    password_confirmation: z
      .string()
      .min(8, 'Confirme a nova palavra-passe.'),
  })
  .refine((data) => data.password === data.password_confirmation, {
    message: 'A confirmação da palavra-passe não coincide.',
    path: ['password_confirmation'],
  });

export type AdminResetPasswordFormValues = z.infer<typeof adminResetPasswordSchema>;

const optionalPositiveId = z.union([z.number().int().positive(), z.null()]).optional();

export function createUserFormSchema(mode: 'create' | 'edit') {
  return z
    .object({
      name: z.string().trim().min(2, 'O nome é obrigatório.').max(120, 'Máximo de 120 caracteres.'),
      email: z.string().trim().email('Indique um e-mail institucional válido.').max(120),
      password: z.string(),
      role: z.enum(USER_ROLE_VALUES),
      is_active: z.boolean(),
      course_id: optionalPositiveId,
      department_id: optionalPositiveId,
      teacher_id: optionalPositiveId,
    })
    .superRefine((data, ctx) => {
      if (mode === 'create' && data.password.trim().length < 8) {
        ctx.addIssue({
          code: 'custom',
          path: ['password'],
          message: 'Defina uma palavra-passe inicial com pelo menos 8 caracteres.',
        });
      }

      if (mode === 'edit' && data.password.trim().length > 0 && data.password.trim().length < 8) {
        ctx.addIssue({
          code: 'custom',
          path: ['password'],
          message: 'A nova palavra-passe deve ter pelo menos 8 caracteres.',
        });
      }

      if (data.role === 'director' && !data.course_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['course_id'],
          message: 'Seleccione o curso associado ao Director de Curso.',
        });
      }

      if (data.role === 'chefe' && !data.department_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['department_id'],
          message: 'Seleccione o departamento associado ao Chefe de Departamento.',
        });
      }

      if (data.role === 'docente' && !data.teacher_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['teacher_id'],
          message: 'Seleccione a ficha de docente associada ao perfil Docente.',
        });
      }
    });
}

export type UserFormValues = z.infer<ReturnType<typeof createUserFormSchema>>;

export const departmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'O nome do departamento é obrigatório.')
    .max(120, 'Máximo de 120 caracteres.'),
  is_active: z.boolean(),
});

export type DepartmentFormValues = z.infer<typeof departmentSchema>;

export const courseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'O código do curso é obrigatório.')
    .max(20, 'Máximo de 20 caracteres.'),
  name: z
    .string()
    .trim()
    .min(2, 'O nome do curso é obrigatório.')
    .max(120, 'Máximo de 120 caracteres.'),
  department_id: z
    .number({ error: 'Seleccione o departamento.' })
    .int()
    .positive('Seleccione o departamento.'),
  duration_years: z
    .number({ error: 'Indique a duração em anos.' })
    .int('Indique um número inteiro.')
    .min(1, 'Mínimo de 1 ano.')
    .max(7, 'Máximo de 7 anos.'),
  is_active: z.boolean(),
});

export type CourseFormValues = z.infer<typeof courseSchema>;

export const teacherSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'O código do docente é obrigatório.')
    .max(20, 'Máximo de 20 caracteres.'),
  name: z
    .string()
    .trim()
    .min(2, 'O nome do docente é obrigatório.')
    .max(120, 'Máximo de 120 caracteres.'),
  phone: z.string().trim().max(40, 'Máximo de 40 caracteres.').optional().or(z.literal('')),
  email: z
    .string()
    .trim()
    .email('Indique um endereço de e-mail válido.')
    .max(120)
    .optional()
    .or(z.literal('')),
  category: z.string().trim().max(80, 'Máximo de 80 caracteres.').optional().or(z.literal('')),
  department_id: z
    .number({ error: 'Seleccione o departamento.' })
    .int()
    .positive('Seleccione o departamento.'),
});

export type TeacherFormValues = z.infer<typeof teacherSchema>;

export const subjectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'O código da disciplina é obrigatório.')
    .max(20, 'Máximo de 20 caracteres.'),
  name: z
    .string()
    .trim()
    .min(2, 'O nome da disciplina é obrigatório.')
    .max(120, 'Máximo de 120 caracteres.'),
  department_id: z
    .number({ error: 'Seleccione o departamento.' })
    .int()
    .positive('Seleccione o departamento.'),
  course_id: optionalPositiveId,
  weekly_hours: z
    .number({ error: 'Indique a carga semanal.' })
    .int('Indique um número inteiro.')
    .min(1, 'Mínimo de 1 aula semanal.')
    .max(20, 'Máximo de 20 aulas semanais.'),
  required_room_type: z.enum(ROOM_TYPE_VALUES),
});

export type SubjectFormValues = z.infer<typeof subjectSchema>;

export const academicClassSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'O código da turma é obrigatório.')
    .max(20, 'Máximo de 20 caracteres.'),
  course_id: z
    .number({ error: 'Seleccione o curso.' })
    .int()
    .positive('Seleccione o curso.'),
  year: z
    .number({ error: 'Indique o ano curricular.' })
    .int('Indique um número inteiro.')
    .min(1, 'Mínimo 1.º ano.')
    .max(7, 'Máximo 7.º ano.'),
  regime: z.enum(REGIME_VALUES),
  student_count: z
    .number({ error: 'Indique o número de estudantes.' })
    .int('Indique um número inteiro.')
    .min(0, 'Não pode ser negativo.')
    .max(500, 'Máximo de 500 estudantes.'),
});

export type AcademicClassFormValues = z.infer<typeof academicClassSchema>;

export const roomSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'O código da sala é obrigatório.')
    .max(20, 'Máximo de 20 caracteres.'),
  name: z.string().trim().max(120, 'Máximo de 120 caracteres.').optional().or(z.literal('')),
  capacity: z
    .number({ error: 'Indique a capacidade da sala.' })
    .int('Indique um número inteiro.')
    .min(1, 'A capacidade mínima é de 1 lugar.')
    .max(2000, 'Máximo de 2000 lugares.'),
  location: z.string().trim().max(120, 'Máximo de 120 caracteres.').optional().or(z.literal('')),
  type: z.enum(ROOM_TYPE_VALUES),
  is_available: z.boolean(),
});

export type RoomFormValues = z.infer<typeof roomSchema>;

export const periodSchema = z
  .object({
    day_of_week: z.number({ error: 'Seleccione o dia da semana.' }).int().min(0, 'Dia inválido.').max(5, 'Dia inválido.'),
    start_time: z
      .string()
      .trim()
      .regex(/^\d{2}:\d{2}$/, 'Indique a hora no formato HH:MM.'),
    end_time: z
      .string()
      .trim()
      .regex(/^\d{2}:\d{2}$/, 'Indique a hora no formato HH:MM.'),
    regime: z.enum(REGIME_VALUES),
  })
  .refine((data) => data.end_time > data.start_time, {
    message: 'A hora de fim deve ser posterior à hora de início.',
    path: ['end_time'],
  });

export type PeriodFormValues = z.infer<typeof periodSchema>;

export const semesterSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, 'A designação do semestre é obrigatória.')
      .max(60, 'Máximo de 60 caracteres.'),
    academic_year: z
      .string()
      .trim()
      .max(20, 'Máximo de 20 caracteres.')
      .optional()
      .or(z.literal('')),
    start_date: z.string().trim().optional().or(z.literal('')),
    end_date: z.string().trim().optional().or(z.literal('')),
    is_active: z.boolean(),
  })
  .refine(
    (data) => {
      if (!data.start_date || !data.end_date) return true;
      return data.end_date > data.start_date;
    },
    {
      message: 'A data de fim deve ser posterior à data de início.',
      path: ['end_date'],
    }
  );

export type SemesterFormValues = z.infer<typeof semesterSchema>;

export const assignmentCreateSchema = z.object({
  semester_id: z.number({ error: 'Seleccione o semestre.' }).int().positive('Seleccione o semestre.'),
  academic_class_id: z.number({ error: 'Seleccione a turma.' }).int().positive('Seleccione a turma.'),
  subject_id: z.number({ error: 'Seleccione a disciplina.' }).int().positive('Seleccione a disciplina.'),
  weekly_lessons: z
    .number({ error: 'Indique a carga semanal.' })
    .int('Indique um número inteiro.')
    .min(1, 'Mínimo de 1 bloco semanal.')
    .max(20, 'Máximo de 20 blocos semanais.'),
  teacher_id: optionalPositiveId,
});

export type AssignmentCreateFormValues = z.infer<typeof assignmentCreateSchema>;

export const assignmentUpdateSchema = z.object({
  weekly_lessons: z
    .number({ error: 'Indique a carga semanal.' })
    .int('Indique um número inteiro.')
    .min(1, 'Mínimo de 1 bloco semanal.')
    .max(20, 'Máximo de 20 blocos semanais.'),
});

export type AssignmentUpdateFormValues = z.infer<typeof assignmentUpdateSchema>;

export const institutionSettingsSchema = z.object({
  institution_name: z
    .string()
    .trim()
    .min(2, 'O nome da instituição é obrigatório.')
    .max(160, 'Máximo de 160 caracteres.'),
  system_name: z
    .string()
    .trim()
    .min(2, 'O nome do sistema é obrigatório.')
    .max(160, 'Máximo de 160 caracteres.'),
  slogan: z
    .string()
    .trim()
    .min(2, 'O lema institucional é obrigatório.')
    .max(200, 'Máximo de 200 caracteres.'),
  academic_year_default: z
    .string()
    .trim()
    .min(4, 'Indique o ano lectivo padrão.')
    .max(20, 'Máximo de 20 caracteres.'),
  lesson_duration_minutes: z
    .number({ error: 'Indique a duração da aula.' })
    .int('Indique um número inteiro.')
    .min(30, 'Mínimo de 30 minutos.')
    .max(180, 'Máximo de 180 minutos.'),
  min_break_minutes: z
    .number({ error: 'Indique o intervalo mínimo.' })
    .int('Indique um número inteiro.')
    .min(0, 'Não pode ser negativo.')
    .max(60, 'Máximo de 60 minutos.'),
  public_teacher_search_enabled: z.boolean().optional(),
});

export type InstitutionSettingsFormValues = z.infer<typeof institutionSettingsSchema>;

export const scheduleGenerateSchema = z.object({
  semester_id: z.number({ error: 'Seleccione o semestre.' }).int().positive('Seleccione o semestre.'),
  course_id: optionalPositiveId,
  regime: z.union([z.enum(REGIME_VALUES), z.null()]).optional(),
  mode: z.enum(['missing_only', 'regenerate']),
  replace_existing: z.boolean(),
  async: z.boolean(),
});

export type ScheduleGenerateFormValues = z.infer<typeof scheduleGenerateSchema>;

export const scheduleLessonSchema = z.object({
  assignment_id: z.number({ error: 'Seleccione a disciplina/turma.' }).int().positive('Seleccione a disciplina/turma.'),
  period_id: z.number({ error: 'Seleccione o período horário.' }).int().positive('Seleccione o período horário.'),
  room_id: z.number({ error: 'Seleccione a sala.' }).int().positive('Seleccione a sala.'),
  teacher_id: optionalPositiveId,
});

export type ScheduleLessonFormValues = z.infer<typeof scheduleLessonSchema>;

export const scheduleUpdateLessonSchema = z.object({
  period_id: z.number({ error: 'Seleccione o período horário.' }).int().positive('Seleccione o período horário.'),
  room_id: z.number({ error: 'Seleccione a sala.' }).int().positive('Seleccione a sala.'),
  teacher_id: optionalPositiveId,
});

export type ScheduleUpdateLessonFormValues = z.infer<typeof scheduleUpdateLessonSchema>;

export const publicationTransitionSchema = z
  .object({
    notes: z.string().trim().max(2000, 'Máximo de 2000 caracteres.').optional().or(z.literal('')),
    requiresNotes: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.requiresNotes && (!data.notes || data.notes.trim().length < 5)) {
      ctx.addIssue({
        code: 'custom',
        path: ['notes'],
        message: 'Indique uma justificativa/observação com pelo menos 5 caracteres.',
      });
    }
  });

export type PublicationTransitionFormValues = z.infer<typeof publicationTransitionSchema>;

export const versionRestoreSchema = z.object({
  reason: z.string().trim().max(500, 'Máximo de 500 caracteres.').optional().or(z.literal('')),
});

export type VersionRestoreFormValues = z.infer<typeof versionRestoreSchema>;

