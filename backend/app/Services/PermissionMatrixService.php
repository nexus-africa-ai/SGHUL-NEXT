<?php

namespace App\Services;

use App\Enums\UserRole;
use App\Models\User;

class PermissionMatrixService
{
    /**
     * Única fonte de verdade no backend sobre permissões e âmbito de cada perfil institucional.
     */
    public function matrix(): array
    {
        return [
            UserRole::ADMIN->value => [
                'label' => 'Administrador',
                'scope' => 'global',
                'description' => 'Controlo global da plataforma, utilizadores, estrutura académica, horários, auditoria e configurações.',
                'permissions' => [
                    'dashboard.view',
                    'users.manage',
                    'roles.view',
                    'departments.manage',
                    'courses.manage',
                    'teachers.manage',
                    'subjects.manage',
                    'classes.manage',
                    'rooms.manage',
                    'periods.manage',
                    'semesters.manage',
                    'assignments.view',
                    'assignments.plan',
                    'assignments.assign_teacher',
                    'availability.manage',
                    'schedules.view_all',
                    'schedules.view_drafts',
                    'schedules.manage',
                    'schedules.generate',
                    'schedules.publish',
                    'reports.view',
                    'reports.export',
                    'audit.view',
                    'settings.manage',
                ],
            ],
            UserRole::DIRECTOR->value => [
                'label' => 'Director de Curso',
                'scope' => 'course',
                'description' => 'Gere turmas, plano curricular das turmas, elaboração e publicação de horários do seu curso.',
                'permissions' => [
                    'dashboard.view',
                    'roles.view',
                    'classes.manage_own_course',
                    'assignments.view_own_course',
                    'assignments.plan_own_course',
                    'availability.manage_self',
                    'schedules.view_published',
                    'schedules.view_drafts_own_course',
                    'schedules.manage_own_course',
                    'schedules.generate_own_course',
                    'schedules.publish_own_course',
                    'reports.view_own_course',
                    'reports.export_own_course',
                ],
            ],
            UserRole::CHEFE->value => [
                'label' => 'Chefe de Departamento',
                'scope' => 'department',
                'description' => 'Gere docentes, disciplinas, disponibilidade e atribuição docente no âmbito do seu departamento.',
                'permissions' => [
                    'dashboard.view',
                    'roles.view',
                    'teachers.manage_own_department',
                    'subjects.manage_own_department',
                    'assignments.view_own_department',
                    'assignments.assign_teacher_own_department',
                    'availability.manage_own_department',
                    'schedules.view_published',
                    'schedules.view_drafts_own_department',
                    'reports.view_own_department',
                    'reports.export_own_department',
                ],
            ],
            UserRole::DOCENTE->value => [
                'label' => 'Docente',
                'scope' => 'teacher',
                'description' => 'Consulta os seus horários publicados e gere a sua disponibilidade lectiva.',
                'permissions' => [
                    'dashboard.view',
                    'availability.manage_self',
                    'schedules.view_own_published',
                ],
            ],
            UserRole::SECRETARIA->value => [
                'label' => 'Registo Académico',
                'scope' => 'global_academic_ops',
                'description' => 'Gere salas, períodos horários e semestres; consulta horários publicados e relatórios.',
                'permissions' => [
                    'dashboard.view',
                    'rooms.manage',
                    'periods.manage',
                    'semesters.manage',
                    'schedules.view_published',
                    'reports.view',
                    'reports.export',
                ],
            ],
            UserRole::DIRECCAO->value => [
                'label' => 'Direcção da Faculdade',
                'scope' => 'institutional_readonly',
                'description' => 'Consulta indicadores institucionais, horários publicados, relatórios e registos de auditoria.',
                'permissions' => [
                    'dashboard.view',
                    'roles.view',
                    'schedules.view_published',
                    'publications.view',
                    'reports.view',
                    'reports.export',
                    'audit.view',
                ],
            ],
            'estudante_publico' => [
                'label' => 'Estudante / Público',
                'scope' => 'public',
                'description' => 'Consulta e exporta exclusivamente horários publicados, sem necessidade de autenticação.',
                'permissions' => [
                    'public.schedules.view',
                    'public.schedules.export',
                ],
            ],
        ];
    }

    public function permissionsForUser(User $user): array
    {
        $roleConfig = $this->matrix()[$user->role->value] ?? null;

        return $roleConfig['permissions'] ?? [];
    }
}
