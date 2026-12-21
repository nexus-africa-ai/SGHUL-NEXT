# Relatório Final — Fase 8: Testes Integrais, Segurança, Integridade e Desempenho

**Sistema:** SGHUL Next Generation (Sistema de Gestão de Horários da Universidade Licungo)  
**Arquitectura:** React 19 + TypeScript + Vite (`frontend/`) · Laravel 13 + PHP 8.3+ + Sanctum (`backend/`) · MySQL 8 / MariaDB · OpenAPI 3.1 (`docs/openapi.yaml`)  
**Estado do Legado:** O directório original `/sghul/` permanece integralmente preservado e inalterado. A Fase 9 ainda não foi iniciada.

---

## 1. Resumo da Auditoria Full-Stack (Fases 1–7)

A auditoria cobriu os fluxos críticos de ponta a ponta: autenticação Sanctum cookie-only, gestão académica, atribuição docente e indisponibilidades, motor de geração assíncrono em 2 fases, grelhas FullCalendar, fluxo de aprovação/publicação/versionamento, os 10 relatórios institucionais, exportação PDF/XLSX e Portal Público.

### Falhas Detectadas e Corrigidas

| Área | Problema Identificado | Correcção Aplicada | Ficheiro(s) |
|---|---|---|---|
| **Relatório de Carga Docente** | `ReportService::reportTeacherWorkload()` filtrava `teachers.is_active`, coluna inexistente na tabela `teachers` (que usa `SoftDeletes`), causando falha SQL `42S22`. | Removida a cláusula inválida; isolamento por curso/departamento mantido via `assignments` e `subject`. | `backend/app/Services/ReportService.php` |
| **Isolamento RBAC e SQL em Relatórios** | `reportChangeHistory()` tinha precedência de `OR` sem agrupamento no filtro `AuditLog` e devolvia a contagem global de `AuditLog` a `Director`/`Chefe`/`Secretaria`. Além disso, `Secretaria` via cursos e versões não publicados em `reportPublicationStats()`, `reportChangeHistory()` e `reportConflictsAndQuality()`. | Agrupado `where(fn ($q) => ...)` para `AuditLog`, restringida a contagem global apenas a `ADMIN`/`DIRECCAO`, e limitada a `SECRETARIA` exclusivamente ao estado `PUBLISHED` (preservando visão total para `DIRECCAO`). | `backend/app/Services/ReportService.php`, `frontend/src/pages/ReportsPage.tsx` |
| **Bloqueio de Publicação em Atribuições** | Criação, edição, remoção de itens do plano e atribuição de docente em `AssignmentService` não verificavam se o horário do curso/semestre estava bloqueado (`in_validation`/`approved`/`published`). | Injectado `ScheduleExecutionService::ensureScopeEditable()` em `createPlanItem()`, `updatePlanItem()`, `deletePlanItem()` e `assignTeacher()`. | `backend/app/Services/AssignmentService.php` |
| **Sobreposição Horária entre Regimes** | `assignTeacher()` verificava indisponibilidade apenas por igualdade de `period_id`, ignorando períodos de outro regime com colisão de horário no mesmo dia. | Substituída a verificação por `$this->conflicts->periodsOverlap()` cruzando todas as indisponibilidades do docente. | `backend/app/Services/AssignmentService.php` |
| **Exposição de Campos em Rota Pública** | `PublicScheduleController::settings()` serializava o modelo Eloquent completo de `InstitutionSetting` sem selecção explícita. | Aplicada projecção estrita com os 7 campos públicos configuráveis (sem `id` ou timestamps internos). | `backend/app/Http/Controllers/Api/V1/PublicScheduleController.php` |
| **Injecção de Fórmulas em XLSX** | Células textuais exportadas para Excel não neutralizavam prefixos de fórmula (`=`, `+`, `-`, `@`, `\t`, `\r`). | Adicionado `sanitizeCellText()` + escrita explícita `DataType::TYPE_STRING` em todas as células textuais de mapas e relatórios XLSX. | `backend/app/Services/ExportService.php` |
| **Resiliência da Fila do Motor** | Faltava `backend/config/queue.php` dedicado e hook `failed()` em `GenerateScheduleJob` caso um worker falhasse por timeout/excepção. | Criado `backend/config/queue.php`, actualizado `backend/.env.example`, e implementado `GenerateScheduleJob::failed()` para transicionar `ScheduleGenerationRun` para `failed`. | `backend/config/queue.php`, `backend/.env.example`, `backend/app/Jobs/GenerateScheduleJob.php` |
| **Consultas N+1** | `PublicationWorkflowService::listPublications()` e `ScheduleExecutionService::applyRun()` executavam consultas repetidas por curso/aula dentro de ciclos. | Pré-carregamento em lote de `Assignment`, `Period` e `Room` indexados por ID. | `backend/app/Services/PublicationWorkflowService.php`, `backend/app/Services/ScheduleExecutionService.php` |
| **Contrato OpenAPI 3.1** | Caminhos duplicados (`/public/schedules` e `/public/schedules/export/{format}`) e ausência de `GET /periods/{id}` e tags de Portal Público/Relatórios. | Duplicados removidos, `GET /periods/{id}` adicionado e tags normalizadas. | `docs/openapi.yaml` |
| **Testes e Responsividade UI** | `RbacIsolationTest` ainda esperava HTTP 501 em `/audit-logs` (implementado na Fase 7); tabelas de Gestão de Utilizadores, Dashboard, Publicações, Versões, Conta e grelha FullCalendar precisavam de contentores `overflow-x-auto` consistentes para ecrãs móveis. | Teste actualizado para `assertOk()` e wrappers `overflow-x-auto` + `min-w-[740px]` aplicados nas páginas e no `FullCalendarTimeGrid`. | `backend/tests/Feature/RbacIsolationTest.php`, `frontend/src/pages/*.tsx`, `frontend/src/components/schedules/FullCalendarTimeGrid.tsx` |

---

## 2. Auditoria da Base de Dados e Migrations

Foram auditadas todas as **22 migrations** (`2026_01_01_000001` a `2026_01_01_000022`) em `backend/database/migrations/`:

- **Integridade Anti-Conflito:** A tabela `schedules` garante unicidade estrutural ao nível do MySQL/MariaDB através de `uq_schedule_teacher`, `uq_schedule_class` e `uq_schedule_room`, complementadas por 6 chaves estrangeiras com `restrictOnDelete`.
- **Integridade de Fluxo e Versionamento:** `schedule_publications` impõe `uq_pub_semester_course` e `schedule_versions` impõe `uq_schedule_version_num` com índice de pesquisa `idx_schedule_versions_lookup`.
- **Desempenho:** Índices compostos confirmados em `teachers(department_id, name)`, `subjects(course_id, name)`, `schedules(semester_id, academic_class_id / teacher_id / room_id)`, `schedule_generation_runs(semester_id, course_id, status)` e `audit_logs`.
- **Autenticação e Fila:** `login_attempts`, `sessions`, `jobs`, `job_batches` e `failed_jobs` devidamente indexadas e compatíveis com MySQL 8 e MariaDB 10.6+.

---

## 3. Estado dos Testes e Verificações

### Verificado e Executado neste Ambiente (Node.js / Vite / TypeScript)
- **Suite de Testes Frontend (`npx tsx --test --tsconfig tsconfig.json frontend/tests/*.ts frontend/tests/*.tsx`):** **34 de 34 testes aprovados (0 falhas)** cobrindo Fases 3, 4, 5, 6, 7 e 8 (validação Zod, RBAC de navegação, cliente HTTP Sanctum sem `localStorage`, SSR das páginas, contracto OpenAPI e alinhamento com `routes/api.php`, integridade do legado `/sghul/`, e wrappers responsivos).
- **Verificação de Tipos, Linter e Build de Produção (`compile_applet` / `lint_applet`):** validados na conclusão desta fase sem erros.

### Pronto para Execução no Ambiente Externo (PHP 8.3+ / Composer / MySQL)
Os binários `php`, `composer` e `mysql` não estão instalados neste container; por esse motivo, os seguintes testes e comandos Laravel foram auditados estaticamente e ficam prontos para execução imediata no servidor PHP/MySQL:
- `php artisan migrate --fresh --seed` (todas as 22 migrations)
- `php artisan test` — incluindo a nova suite `backend/tests/Feature/Phase8IntegrationAndSecurityTest.php` (7 cenários de integração, RBAC, bloqueio de publicação, sobreposição cross-regime, projecção pública, sanitização XLSX e falha de worker).
- `php artisan queue:work --tries=1 --timeout=120`

---

## 4. Documentação Actualizada
- `docs/instalacao.md` — guia actualizado com configuração de Queue Worker, Supervisor, checklist HTTPS de produção e comandos de teste da Fase 8.
- `docs/migracao-bd.md` — inventário completo das 22 migrations, índices compostos e chaves estrangeiras.
- `docs/openapi.yaml` — contrato OpenAPI 3.1 saneado e sem chaves duplicadas.
- `walkthrough.md` — sumário de segurança e verificação reproduzível das correcções aplicadas.
