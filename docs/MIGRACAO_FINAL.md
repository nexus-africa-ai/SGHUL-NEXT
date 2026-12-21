# Plano e Procedimento Final de Migração — SGHUL (`sghul` → `sghul_ng`)

Este documento define o procedimento oficial, **auditado, transaccional e não-destrutivo** para migrar os dados do sistema legado em `/sghul/` (`sghul/database/schema.sql`) para o **SGHUL Next Generation** (`sghul_ng`).

---

## 1. Auditoria Comparativa: Schema Legado vs Novo Schema (22 Migrations)

A análise directa de `/sghul/database/schema.sql` (14 tabelas) face às 22 migrations em `/backend/database/migrations/` confirma:

| Tabela Legada (`sghul`) | Tabela Destino (`sghul_ng`) | Correspondência e Transformações | Perda de Informação? |
|---|---|---|---|
| `departamento` (`id`, `nome`) | `departments` (`id`, `name`, `is_active`, timestamps, soft deletes) | Preserva `id` e `nome` → `name`; inicializa `is_active = true`. | Nenhuma |
| `curso` (`id`, `codigo`, `nome`, `id_departamento`, `duracao`) | `courses` (`id`, `code`, `name`, `department_id`, `duration_years`, `is_active`) | Preserva `id` e todos os campos; inicializa `is_active = true`. | Nenhuma |
| `docente` (`id`, `codigo`, `nome`, `contacto`, `email`, `categoria`, `id_departamento`) | `teachers` (`id`, `code`, `name`, `phone`, `email`, `category`, `department_id`) | Preserva `id` e todos os campos; normaliza e-mail para minúsculas. | Nenhuma |
| `disciplina` (`id`, `codigo`, `nome`, `id_departamento`, `carga_horaria`) | `subjects` (`id`, `code`, `name`, `department_id`, `course_id`, `weekly_hours`, `required_room_type`) | Preserva `id` e campos originais; `course_id = NULL` (opcional na Fase 5) e `required_room_type = 'Sala de aula'` por omissão. | Nenhuma |
| `sala` (`id`, `codigo`, `capacidade`, `localizacao`, `tipo`) | `rooms` (`id`, `code`, `name`, `capacity`, `location`, `type`, `is_available`) | Preserva `id`; sintetiza `name` (`codigo — localizacao`), inicializa `is_available = true` e normaliza `tipo` para o ENUM (`Sala de aula`, `Laboratório`, `Anfiteatro`). | Nenhuma |
| `turma` (`id`, `codigo`, `id_curso`, `ano`, `regime`, `num_alunos`) | `classes` (`id`, `code`, `course_id`, `year`, `regime`, `student_count`) | Preserva `id` e todos os campos com validação estrita de `regime`. | Nenhuma |
| `periodo` (`id`, `dia`, `hora_inicio`, `hora_fim`, `regime`) | `periods` (`id`, `day_of_week`, `start_time`, `end_time`, `regime`) | Preserva `id`; `UNIQUE` melhorado de `(dia, hora_inicio)` para `(day_of_week, start_time, regime)`. | Nenhuma |
| `semestre` (`id`, `nome`, `activo`) | `semesters` (`id`, `name`, `academic_year`, `is_active`) | Preserva `id`; extrai `academic_year` (ex. `2027`) quando presente no nome. | Nenhuma |
| `utilizador` (`id`, `nome`, `email`, `senha`, `perfil`, `activo`, `id_curso`, `id_departamento`, `id_docente`) | `users` (`id`, `name`, `email`, `password`, `role`, `is_active`, `course_id`, `department_id`, `teacher_id`) | Preserva `id` e hash `password` (`$2y$...`) sem alteração; normaliza `email` para minúsculas e mantém `course_id`/`department_id`/`teacher_id` conforme perfil. | Nenhuma |
| `atribuicao` (`id`, `id_semestre`, `id_turma`, `id_disciplina`, `id_docente`, `aulas_semana`) | `assignments` (`id`, `semester_id`, `academic_class_id`, `subject_id`, `teacher_id`, `weekly_lessons`) | Preserva `id` e atribuições originais (incluindo `teacher_id` nulo quando pendente). | Nenhuma |
| `horario` (`id`, `id_semestre`, `id_atribuicao`, `id_turma`, `id_docente`, `id_sala`, `id_periodo`) | `schedules` (`id`, `semester_id`, `assignment_id`, `academic_class_id`, `teacher_id`, `room_id`, `period_id`) | Preserva `id` e índices únicos `uq_schedule_teacher`, `uq_schedule_class`, `uq_schedule_room`. | Nenhuma |
| `indisponivel` (`id_docente`, `id_periodo`) | `teacher_unavailabilities` (`id`, `teacher_id`, `period_id`, `reason`) | Preserva pares `(teacher_id, period_id)`. | Nenhuma |
| `publicacao` (`id_semestre`, `id_curso`, `quando`) | `schedule_publications` + `schedule_versions` | Converte para `status = 'published'`, `published_at = quando`, `current_version_number = 1` e cria snapshot JSON v1 (`migrated_published`). | Nenhuma |
| `tentativa` (`chave`, `quando`) | *(não migrada; substituída por `login_attempts`)* | Registos voláteis/temporários de tentativas de login antigas; nova tabela `login_attempts` inicia limpa. | Nenhuma perda de dados académicos ou de contas |

---

## 2. Controlos de Integridade Incorporados no Comando `sghul:migrate-legacy`

O serviço `App\Services\LegacyMigrationService` executa **antes de escrever qualquer registo** uma auditoria completa com geração obrigatória de relatório JSON (`storage/logs/sghul_legacy_migration_*.json`):

1. **Bloqueio de Base Destino Povoada:** recusa escrever caso as tabelas destino já contenham registos (a menos que `--allow-non-empty` seja explicitamente passado).
2. **Detecção de Duplicados:** verifica duplicados de `id`, códigos (`curso`, `docente`, `disciplina`, `sala`, `turma`), nomes (`departamento`, `semestre`), `utilizador.email` normalizado, `utilizador.id_docente`, `periodo` `(dia, hora_inicio, regime)` e `atribuicao` `(id_semestre, id_turma, id_disciplina)`.
3. **Verificação de Chaves Estrangeiras:** valida 100% das referências em `curso`, `docente`, `disciplina`, `turma`, `utilizador`, `atribuicao`, `horario`, `indisponivel` e `publicacao`.
4. **Validação de Campos Obrigatórios, Hashes e Enums:** verifica e-mail válido, capacidades/cargas horárias positivas, `hora_inicio < hora_fim`, perfil válido, tipo de sala reconhecível e compatibilidade de todos os hashes `senha` via `Hash::info()`.
5. **Detecção de Conflitos em `horario`:** detecta colisões directas de docente/turma/sala, sobreposições temporais entre regimes, indisponibilidade do docente (`indisponivel`), lotação da sala inferior ao n.º de alunos e divergência de regime turma vs período.
6. **Aborto Limpo em Caso de Incompatibilidade:** se existir qualquer erro bloqueante, o comando termina com código `1`, grava o relatório detalhado e **não altera nenhuma tabela**. (Opcionalmente, após análise do relatório, conflitos exclusivos em `horario` podem ser isolados com `--skip-conflicting-schedules`, ficando registados no relatório.)

---

## 3. Procedimento Operacional Passo a Passo

### Passo 1 — Backup Obrigatório e Verificação de Integridade

```bash
BACKUP_FILE="/var/backups/sghul/backup_sghul_$(date +%Y%m%d_%H%M%S).sql"
mkdir -p /var/backups/sghul
mysqldump -u root -p --single-transaction --routines --triggers --events sghul > "$BACKUP_FILE"

# Verificar tamanho e integridade sintáctica do dump
ls -lh "$BACKUP_FILE"
tail -n 20 "$BACKUP_FILE"
sha256sum "$BACKUP_FILE" > "${BACKUP_FILE}.sha256"
```

> **Regra de Ouro:** Não avance para o Passo 3 sem confirmar o ficheiro de backup e o seu checksum `.sha256`.

### Passo 2 — Simulação Completa (`--dry-run`) em Ambiente Real ou Staging

Configure `LEGACY_DB_*` em `backend/.env` apontando para o utilizador `sghul_legacy_ro` (apenas-leitura):

```bash
cd /var/www/sghul-ng/backend
php artisan sghul:migrate-legacy --dry-run --verify-hash-sample="SENHA_CONHECIDA_OPCIONAL"
```

Inspeccione o relatório gerado em `storage/logs/sghul_legacy_migration_*.json`. Corrija na origem (ou analise caso a caso) qualquer erro reportado antes de prosseguir.

### Passo 3 — Execução Transaccional da Migração

```bash
php artisan sghul:migrate-legacy
```

Se a base destino (`sghul_ng`) tiver sido previamente migrada sem registos académicos (apenas `institution_settings` das migrations), todas as 13 tabelas serão migradas dentro de uma única transacção atómica (`DB::transaction`), gerando snapshots iniciais `v1` para todas as publicações existentes e registo em `audit_logs`.

### Passo 4 — Reconciliação Pós-Migração (SQL)

Execute a consulta de conferência nas duas bases e confirme igualdade exacta das contagens:

```sql
SELECT 'departamento' AS tabela, (SELECT COUNT(*) FROM sghul.departamento) AS legado, (SELECT COUNT(*) FROM sghul_ng.departments) AS novo
UNION ALL SELECT 'curso', (SELECT COUNT(*) FROM sghul.curso), (SELECT COUNT(*) FROM sghul_ng.courses)
UNION ALL SELECT 'docente', (SELECT COUNT(*) FROM sghul.docente), (SELECT COUNT(*) FROM sghul_ng.teachers)
UNION ALL SELECT 'disciplina', (SELECT COUNT(*) FROM sghul.disciplina), (SELECT COUNT(*) FROM sghul_ng.subjects)
UNION ALL SELECT 'sala', (SELECT COUNT(*) FROM sghul.sala), (SELECT COUNT(*) FROM sghul_ng.rooms)
UNION ALL SELECT 'turma', (SELECT COUNT(*) FROM sghul.turma), (SELECT COUNT(*) FROM sghul_ng.classes)
UNION ALL SELECT 'periodo', (SELECT COUNT(*) FROM sghul.periodo), (SELECT COUNT(*) FROM sghul_ng.periods)
UNION ALL SELECT 'semestre', (SELECT COUNT(*) FROM sghul.semestre), (SELECT COUNT(*) FROM sghul_ng.semesters)
UNION ALL SELECT 'utilizador', (SELECT COUNT(*) FROM sghul.utilizador), (SELECT COUNT(*) FROM sghul_ng.users)
UNION ALL SELECT 'atribuicao', (SELECT COUNT(*) FROM sghul.atribuicao), (SELECT COUNT(*) FROM sghul_ng.assignments)
UNION ALL SELECT 'horario', (SELECT COUNT(*) FROM sghul.horario), (SELECT COUNT(*) FROM sghul_ng.schedules)
UNION ALL SELECT 'indisponivel', (SELECT COUNT(*) FROM sghul.indisponivel), (SELECT COUNT(*) FROM sghul_ng.teacher_unavailabilities)
UNION ALL SELECT 'publicacao', (SELECT COUNT(*) FROM sghul.publicacao), (SELECT COUNT(*) FROM sghul_ng.schedule_publications);
```

### Passo 5 — Plano de Contingência (Rollback)

1. A base `sghul` e a pasta `/sghul/` permanecem intocadas durante todo o processo.
2. Em caso de anomalia funcional pós-corte, basta redireccionar o vhost Nginx de volta para `/sghul/` (zero perda de dados), restaurar `sghul` a partir de `$BACKUP_FILE` se necessário, ou limpar exclusivamente `sghul_ng` após diagnóstico.
