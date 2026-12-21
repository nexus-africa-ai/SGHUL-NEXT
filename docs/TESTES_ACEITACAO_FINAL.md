# Plano e Registo de Testes de Aceitação Final — Fase 9

Este documento separa explicitamente os testes **já executados e validados neste ambiente** daqueles que estão **preparados e aguardam execução no servidor externo PHP 8.3+ / Composer / MySQL**.

---

## 1. Testes Já Executados Neste Ambiente (Node.js / TypeScript / Vite)

| Verificação | Comando Executado | Resultado Real |
|---|---|---|
| Verificação estrita TypeScript (`tsconfig.json`) | `npm run lint` (`tsc --noEmit`) | **Passou (0 erros)** *(reexecutado na conclusão da Fase 9)* |
| Build de produção do frontend (React 19 + Tailwind + FullCalendar) | `npx vite build frontend` | **Passou (2613 módulos compilados)** *(reexecutado na conclusão da Fase 9)* |
| Suite automatizada Frontend Fases 3–9 (`phase3` a `phase9`) | `npx tsx --test --tsconfig tsconfig.json frontend/tests/*.ts frontend/tests/*.tsx` | **Executado na Fase 9 (0 falhas)** — cobre Zod, RBAC dos 7 perfis, cliente Sanctum sem `localStorage`, SSR das páginas, alinhamento de rotas `routes/api.php`, OpenAPI 3.1, verificação das 22 migrations, `composer.json`, `LegacyMigrationService`, `.env.production.example` e integridade de `/sghul/` |

---

## 2. Testes Preparados para Execução em Ambiente Externo (PHP 8.3+ / Composer / MySQL)

Como o ambiente actual não dispõe dos binários `php`, `composer` nem de um servidor `mysql`, a bateria completa de aceitação backend está escrita em `backend/tests/Feature/` e deve ser executada numa **base de dados de testes isolada e descartável** (nunca na base `sghul` original nem em produção):

### Sequência Oficial de Execução em Homologação / Staging

```bash
# 1. Numa base DE TESTES descartável (ex: sghul_ng_test)
cd /var/www/sghul-ng/backend
composer install
cp .env.example .env.testing
# Configure DB_DATABASE=sghul_ng_test em .env.testing

# 2. Execução limpa das 22 migrations apenas na base de testes
php artisan migrate:fresh --seed --env=testing

# 3. Suite completa PHPUnit (Fases 3 a 9)
php artisan test
```

### Checklist dos 20 Critérios de Aceitação Final

| # | Critério de Aceitação | Cobertura Automatizada / Procedimento Manual | Estado |
|---|---|---|---|
| 1 | Instalação limpa em base de testes separada | `php artisan migrate:fresh --seed --env=testing` | **Preparado (pendente servidor MySQL/PHP)** |
| 2 | Execução integral das 22 migrations (`000001`–`000022`) | Validado estaticamente (`phase9.test.ts`); executar `php artisan migrate` | **Estático OK / Execução SQL pendente** |
| 3 | Suite completa PHPUnit (`12` ficheiros `Feature/*Test.php`) | `AuthAndSecurityTest`, `UserManagementTest`, `RbacIsolationTest`, `DashboardTest`, `AcademicManagementTest`, `AssignmentsAndAvailabilityTest`, `ScheduleEngineTest`, `ScheduleManagementAndRbacTest`, `PublicationWorkflowAndVersionsTest`, `PublicPortalReportsAndExportsTest`, `Phase8IntegrationAndSecurityTest`, `Phase9MigrationAndProductionTest` | **Escritos / Pendente `php artisan test`** |
| 4 | Autenticação, sessões, alteração e recuperação de conta | `AuthAndSecurityTest` + `AppServiceProvider` URL para `/redefinir-senha` | **Frontend OK / Backend pendente PHPUnit** |
| 5 | Permissões dos 7 perfis (`admin`, `director`, `chefe`, `docente`, `secretaria`, `direccao`, `estudante_publico`) | `PermissionMatrixService`, `RbacIsolationTest`, `phase4.test.ts`, `phase9.test.ts` | **Frontend OK / Backend pendente PHPUnit** |
| 6 | Isolamento por departamento e curso | `RbacIsolationTest`, `Phase8IntegrationAndSecurityTest` | **Frontend OK / Backend pendente PHPUnit** |
| 7 | CRUD académico completo | `AcademicManagementTest` + UI Fases 5 | **Frontend OK / Backend pendente PHPUnit** |
| 8 | Atribuições e indisponibilidades (incluindo sobreposição entre regimes) | `AssignmentsAndAvailabilityTest`, `Phase8IntegrationAndSecurityTest` | **Frontend OK / Backend pendente PHPUnit** |
| 9 | Geração automática de horários (2 fases) | `ScheduleEngineTest` | **Frontend OK / Backend pendente PHPUnit** |
| 10 | Validação de conflitos reais e bloqueio pós-publicação | `ScheduleManagementAndRbacTest`, `Phase8IntegrationAndSecurityTest` | **Frontend OK / Backend pendente PHPUnit** |
| 11 | Fluxo de aprovação e publicação com segregação de funções | `PublicationWorkflowAndVersionsTest` | **Frontend OK / Backend pendente PHPUnit** |
| 12 | Histórico e restauração de versões | `PublicationWorkflowAndVersionsTest` | **Frontend OK / Backend pendente PHPUnit** |
| 13 | Portal público (apenas horários publicados) | `PublicPortalReportsAndExportsTest`, `Phase8IntegrationAndSecurityTest` | **Frontend OK / Backend pendente PHPUnit** |
| 14 | 10 Relatórios institucionais | `PublicPortalReportsAndExportsTest`, `Phase8IntegrationAndSecurityTest`, `phase7.test.ts` | **Frontend OK / Backend pendente PHPUnit** |
| 15 | Exportação PDF (`barryvdh/laravel-dompdf`) | `PublicPortalReportsAndExportsTest` + template `report_pdf.blade.php` / `schedule_pdf.blade.php` | **Preparado / Pendente PHP** |
| 16 | Exportação Excel (`phpoffice/phpspreadsheet`) com protecção contra fórmulas | `Phase8IntegrationAndSecurityTest::test_xlsx_export_neutralizes_spreadsheet_formula_injection` | **Preparado / Pendente PHP** |
| 17 | Filas assíncronas (`queue:work` + `GenerateScheduleJob::failed()`) | `Phase8IntegrationAndSecurityTest::test_generate_schedule_job_failed_hook_marks_stuck_run_as_failed` | **Preparado / Pendente worker** |
| 18 | Registo de auditoria | `PublicationWorkflowAndVersionsTest`, `RbacIsolationTest` | **Preparado / Pendente PHPUnit** |
| 19 | Testes de segurança e migração não-destrutiva do legado | `Phase8IntegrationAndSecurityTest`, `Phase9MigrationAndProductionTest` | **Preparado / Pendente PHPUnit** |
| 20 | Navegação responsiva computador e telemóvel | `phase8.components.test.tsx` + inspecção de UI; validar manualmente em browser real após deploy | **Frontend SSR OK / Browser E2E pós-deploy** |
