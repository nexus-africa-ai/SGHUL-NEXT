# Plano de Migração da Base de Dados Original (`sghul` → `sghul_ng`)

Este guia assegura a migração integral e **não-destrutiva** dos dados do sistema SGHUL original (`sghul/database/schema.sql`) para o SGHUL Next Generation.

---

## 1. Princípios de Segurança da Migração

1. **A base original nunca é apagada nem alterada:** O comando `php artisan sghul:migrate-legacy` liga-se à base `sghul` em modo apenas-leitura (`legacy_mysql`) e escreve apenas na nova base `sghul_ng` (`mysql`), dentro de uma transacção atómica (`DB::transaction`).
2. **Preservação de Chaves Primárias (`id`):** Todos os `id` originais são preservados, garantindo continuidade de referências externas e relatórios antigos.
3. **Compatibilidade de Palavras-Passe (`Hash::check()`):**
   - O sistema original gerava hashes com `password_hash($senha, PASSWORD_DEFAULT)` (bcrypt `$2y$...`).
   - O Laravel utiliza o mesmo algoritmo bcrypt/Argon2id via `Hash::check()`.
   - Antes de gravar qualquer utilizador, o migrador valida todos os registos com `Hash::info($u->senha)` e opcionalmente valida um utilizador de amostra via `Hash::check()`.
   - No primeiro login após a migração, o `AuthService` executa `Hash::check()` contra o hash preservado e actualiza progressivamente com `Hash::needsRehash()` caso o factor de custo tenha mudado.

---

## 2. Mapeamento Tabela a Tabela

| Tabela Original (`sghul`) | Tabela Nova (`sghul_ng`) | Transformações e Melhorias |
|---|---|---|
| `departamento` | `departments` | Preserva `id`, `nome` → `name`; adiciona `timestamps` e `soft_deletes`. |
| `curso` | `courses` | Preserva `id`, `codigo`, `nome`, `id_departamento`, `duracao`. |
| `docente` | `teachers` | Preserva todos os campos; adiciona índice composto `(department_id, name)`. |
| `disciplina` | `subjects` | Preserva carga horária; adiciona `required_room_type` (por omissão `'Sala de aula'`). |
| `sala` | `rooms` | Preserva `codigo`, `capacidade`, `localizacao`, `tipo` (ENUM validado). |
| `turma` | `classes` | Preserva `codigo`, `id_curso`, `ano`, `regime`, `num_alunos`. |
| `periodo` | `periods` | `UNIQUE` actualizado para `(day_of_week, start_time, regime)`. |
| `semestre` | `semesters` | Preserva `nome` e `activo` → `is_active`. |
| `utilizador` | `users` | Preserva hash original da `senha`; limpa `teacher_id` caso o perfil não utilize ficha docente. |
| `atribuicao` | `assignments` | Preserva atribuições turma/disciplina/docente/semestre. |
| `horario` | `schedules` | Preserva todas as aulas e índices únicos (`uq_schedule_teacher`, `uq_schedule_class`, `uq_schedule_room`). |
| `indisponivel` | `teacher_unavailabilities` | Preserva pares `(teacher_id, period_id)` + suporte a `reason`. |
| `publicacao` | `schedule_publications` | Converte publicações existentes para `status = 'published'` mantendo `published_at = quando`; estendido na Fase 7 com `rejected_by`, `rejected_at`, `rejection_reason`, `current_version_number`, `quality_score`. |
| *(novo)* | `schedule_versions` | Snapshots JSON imutáveis das versões de horários por curso/semestre, com `action_type` e `quality_metrics`. |
| *(novo)* | `audit_logs` | Rastreabilidade de acções, utilizador, IP e alterações JSON. |
| *(novo)* | `institution_settings` | Parâmetros institucionais configuráveis da UniLicungo, incluindo `public_teacher_search_enabled`. |
| *(novo)* | `sessions` / `personal_access_tokens` | Sessões HTTP de servidor (Sanctum stateful) e tokens de acesso opcional. |
| *(novo)* | `login_attempts` | Bloqueio progressivo de tentativas de autenticação por IP/email (`attempt_key`, `locked_until`). |
| *(novo)* | `schedule_generation_runs` | Execuções do motor inteligente, métricas de qualidade, diagnósticos e pré-visualizações JSON. |
| *(novo)* | `jobs` / `job_batches` / `failed_jobs` | Fila assíncrona Laravel em base de dados MySQL/MariaDB. |

---

## 3. Inventário Completo das 22 Migrations e Integridade Estrutural

Todas as migrations residem em `backend/database/migrations/` e seguem ordem cronológica compatível com MySQL 8.0+ e MariaDB 10.6+:

1. `2026_01_01_000001_create_departments_table.php` — `departments` (`SoftDeletes`, nome único).
2. `2026_01_01_000002_create_courses_table.php` — `courses` (`department_id` FK `restrictOnDelete`, `code` único).
3. `2026_01_01_000003_create_teachers_table.php` — `teachers` (`department_id` FK `restrictOnDelete`, `code` único, índice composto `(department_id, name)`, `SoftDeletes`).
4. `2026_01_01_000004_create_subjects_table.php` — `subjects` (`department_id` FK `restrictOnDelete`, `code` único).
5. `2026_01_01_000005_create_rooms_table.php` — `rooms` (`code` único, `type` ENUM validado, `capacity`, `SoftDeletes`).
6. `2026_01_01_000006_create_classes_table.php` — `classes` (`course_id` FK `restrictOnDelete`, `code` único, `regime`).
7. `2026_01_01_000007_create_periods_table.php` — `periods` (índice único composto `(day_of_week, start_time, regime)`).
8. `2026_01_01_000008_create_semesters_table.php` — `semesters` (`is_active` indexado).
9. `2026_01_01_000009_create_users_table.php` — `users` (FKs `teacher_id`, `department_id`, `course_id` com `nullOnDelete`, `role` ENUM).
10. `2026_01_01_000010_create_assignments_table.php` — `assignments` (FKs `semester_id`, `academic_class_id`, `subject_id`, `teacher_id`, restrição única por semestre/turma/disciplina).
11. `2026_01_01_000011_create_schedules_table.php` — `schedules` (6 FKs `restrictOnDelete` e 3 restrições `UNIQUE` anti-conflito: `uq_schedule_teacher`, `uq_schedule_class`, `uq_schedule_room`, além de índices compostos por semestre).
12. `2026_01_01_000012_create_teacher_unavailabilities_table.php` — `teacher_unavailabilities` (par único `(teacher_id, period_id)`).
13. `2026_01_01_000013_create_schedule_publications_table.php` — `schedule_publications` (par único `uq_pub_semester_course` e FKs de workflow para `users`).
14. `2026_01_01_000014_create_schedule_versions_table.php` — `schedule_versions` (chave única `uq_schedule_version_num` e índice composto `idx_schedule_versions_lookup`).
15. `2026_01_01_000015_create_audit_logs_table.php` — `audit_logs` (índices em `action`, `auditable_type/auditable_id`, `user_id`, `created_at`).
16. `2026_01_01_000016_create_institution_settings_table.php` — `institution_settings`.
17. `2026_01_01_000017_create_sessions_and_personal_access_tokens_tables.php` — `sessions` e `personal_access_tokens`.
18. `2026_01_01_000018_create_login_attempts_table.php` — `login_attempts` (`attempt_key` único, `locked_until` indexado).
19. `2026_01_01_000019_enhance_academic_tables_for_phase5.php` — adiciona `is_active` (`departments`, `courses`), `course_id` + `idx_subjects_course_name` (`subjects`), `name`/`is_available` (`rooms`) e `academic_year`/`start_date`/`end_date` (`semesters`).
20. `2026_01_01_000020_create_schedule_generation_runs_table.php` — `schedule_generation_runs` (índices compostos `idx_sgr_sem_course_status` e `idx_sgr_user_created`).
21. `2026_01_01_000021_create_jobs_tables.php` — `jobs`, `job_batches`, `failed_jobs` (guardadas com `Schema::hasTable`).
22. `2026_01_01_000022_enhance_publications_and_settings_for_phase7.php` — campos de rejeição, versionamento e qualidade em `schedule_publications`/`schedule_versions` e `public_teacher_search_enabled` em `institution_settings`.

---

## 4. Procedimento Passo a Passo

### Passo 1 — Backup Obrigatório da Base Original
```bash
mysqldump -u root -p --single-transaction --routines --triggers sghul > backup_sghul_pre_migracao.sql
```

### Passo 2 — Simulação Segura (Dry-Run)
Valida ligações e compatibilidade dos hashes de palavra-passe sem escrever na base destino:
```bash
php artisan sghul:migrate-legacy --dry-run --verify-hash-sample=demo12345
```

### Passo 3 — Execução Transaccional da Migração
```bash
php artisan sghul:migrate-legacy
```

### Passo 4 — Reconciliação Pós-Migração
Confirmar que as contagens por tabela coincidem entre `sghul` e `sghul_ng` e verificar integridade referencial antes de activar o sistema em produção.
