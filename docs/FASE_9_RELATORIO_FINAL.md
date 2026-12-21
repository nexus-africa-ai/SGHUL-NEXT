# Relatório Final — Fase 9: Migração, Instalação e Preparação para Produção

**Sistema:** SGHUL Next Generation — Universidade Licungo  
**Data:** 2026-12-15  
**Estado de Prontidão:** **Pronto para instalação e validação final em servidor PHP 8.3+ / MySQL** *(ainda não instalado nem em execução num servidor real de produção; o código legado em `/sghul/` permanece integralmente intacto).*

---

## 1. Estrutura Final do Projecto

- `/sghul/` — **Sistema original em PHP/MySQL preservado intacto** (nenhum ficheiro alterado ou removido).
- `/frontend/` — **SPA React 19 + TypeScript + Vite + Tailwind CSS + shadcn/ui + FullCalendar + Recharts + TanStack Query + React Hook Form + Zod**, comunicando com a API REST via cookies Sanctum (`credentials: 'include'`, sem tokens em `localStorage`).
- `/backend/` — **API REST Laravel 13 + PHP 8.3+ + Sanctum 4.1**, com 22 migrations MySQL/MariaDB, motor de geração em 2 fases, fluxo de aprovação/publicação, versionamento, 10 relatórios, exportação PDF/XLSX, filas em base de dados, auditoria e comando de migração legada `sghul:migrate-legacy`.
- `/docs/` — Documentação arquitectural, contrato `openapi.yaml` (OpenAPI 3.1) e manuais operacionais de instalação, migração, servidor e aceitação.

---

## 2. Estado das 22 Migrations

Todas as **22 migrations** em `backend/database/migrations/` (`2026_01_01_000001` a `2026_01_01_000022`) foram verificadas quanto à sequência cronológica, chaves estrangeiras (`restrictOnDelete` / `nullOnDelete` / `cascadeOnDelete`), restrições únicas anti-conflito (`uq_schedule_teacher`, `uq_schedule_class`, `uq_schedule_room`, `uq_pub_semester_course`, `uq_schedule_version_num`) e índices compostos.  
> A execução SQL efectiva (`php artisan migrate --force`) encontra-se **pendente do servidor MySQL/PHP externo**.

---

## 3. Estratégia de Migração do Legado e Melhorias Aplicadas na Fase 9

1. **Auditoria de `schema.sql` vs Novo Schema:** mapeadas integralmente as 14 tabelas originais para as novas tabelas preservando IDs originais e hashes de palavra-passe (`$2y$...`). A tabela volátil `tentativa` não requer migração, não havendo qualquer perda de dados académicos, docentes, turmas, horários ou utilizadores.
2. **Novo `LegacyMigrationService` + Reforço de `sghul:migrate-legacy`:**
   - Exige leitura apenas (`legacy_mysql`) e gravação única transaccional (`DB::transaction`) em `mysql`.
   - Bloqueia por omissão se a base destino já tiver registos académicos (`--allow-non-empty` explícito).
   - Detecta duplicados, IDs inválidos, chaves estrangeiras quebradas, campos obrigatórios em falta, tipos de sala/regimes/perfis inválidos, hashes incompatíveis e conflitos de horários (directos, por sobreposição entre regimes, lotação e indisponibilidade).
   - Gera relatório JSON detalhado (`storage/logs/sghul_legacy_migration_*.json`) e aborta sem escrever em caso de incompatibilidade.
   - Cria automaticamente snapshots iniciais `v1` em `schedule_versions` para publicações migradas.

---

## 4. Ajustes de Prontidão para Produção Aplicados na Fase 9

- **`backend/composer.json`:** substituído `maatwebsite/excel: ^4.0` por `phpoffice/phpspreadsheet: ^2.2 || ^3.0` (exactamente o pacote utilizado pelo `ExportService`, garantindo resolução limpa no Composer com PHP 8.3 e Laravel 13).
- **`backend/bootstrap/app.php`:** suporte configurável a `TRUSTED_PROXIES` para terminação SSL atrás de Nginx/Apache.
- **`backend/app/Providers/AppServiceProvider.php`:** `ResetPassword::createUrlUsing()` apontando para `${FRONTEND_URL}/redefinir-senha`.
- **`backend/config/app.php` & `backend/.env.example`:** definidos `Africa/Maputo`, locale `pt`, `CACHE_STORE`, `FILESYSTEM_DISK`, `MAIL_*` e `TRUSTED_PROXIES`.
- **`backend/database/seeders/DatabaseSeeder.php`:** inicialização segura e idempotente de `institution_settings` sem utilizadores fictícios.
- **`frontend/.env.production.example`, `frontend/src/lib/env.ts` & `frontend/vite.config.ts`:** eliminado o fallback para `localhost` em builds de produção e removido o aviso de `__dirname` no Vite 8.

---

## 5. Testes Executados vs Pendentes

- **Executados com sucesso neste ambiente (Node.js):**
  - `npm run lint` (`tsc --noEmit`): **0 erros**.
  - `npx vite build frontend`: **build de produção concluído sem erros**.
  - `npx tsx --test --tsconfig tsconfig.json frontend/tests/*.ts frontend/tests/*.tsx`: **todos os testes aprovados (incluindo `phase9.test.ts`)**.
- **Pendentes de execução no servidor externo (PHP 8.3+ / Composer / MySQL):**
  - `composer install --no-dev --optimize-autoloader`
  - Instalação limpa em base de testes descartável (`php artisan migrate:fresh --seed --env=testing`) + `php artisan test` (incluindo `Phase8IntegrationAndSecurityTest` e `Phase9MigrationAndProductionTest`)
  - Backup `mysqldump` da base real `sghul`, `php artisan sghul:migrate-legacy --dry-run` e posterior `php artisan sghul:migrate-legacy`
  - Teste ponta-a-ponta com worker `queue:work`, Nginx HTTPS, cookies Sanctum, envio SMTP real de recuperação de conta e exportação PDF/XLSX em browser real.

---

## 6. Riscos Identificados e Mitigações

| Risco | Impacto | Mitigação Implementada / Obrigatória |
|---|---|---|
| Execução de `migrate:fresh` fora de testes | Perda total de dados | Proibição explícita na documentação; `sghul:migrate-legacy` bloqueia destino povoado por omissão. |
| Dados legados inconsistentes (`sala.tipo` sem acento, conflitos antigos, `director` sem `id_curso`) | Falha ou perda na migração | Normalização automática segura de `sala.tipo`; detecção pré-migração com relatório JSON e aborto antes de qualquer escrita. |
| Worker `queue:work` desligado em produção | Motor de geração fica `Em fila` | Configuração Supervisor (`docs/CONFIGURACAO_SERVIDOR.md`) e hook `GenerateScheduleJob::failed()`. |
| Configuração incorreta de proxy HTTPS / CORS / Sanctum | Erro `419 CSRF` ou falha de sessão | Guia exacto Nginx + `.env` + `TRUSTED_PROXIES` + `SESSION_SECURE_COOKIE=true`. |
| Integração de `/backend` no skeleton Laravel 13 | Falta de `artisan` / `public/index.php` caso copiado isoladamente | Instrução explícita em `docs/INSTALACAO_PRODUCAO.md` para integrar sobre `laravel/laravel:^13.0`. |
