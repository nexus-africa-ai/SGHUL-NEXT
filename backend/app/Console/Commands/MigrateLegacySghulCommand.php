<?php

namespace App\Console\Commands;

use App\Services\LegacyMigrationService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

class MigrateLegacySghulCommand extends Command
{
    protected $signature = 'sghul:migrate-legacy
                            {--dry-run : Executa apenas a auditoria de compatibilidade e hashes sem escrever na base destino}
                            {--verify-hash-sample= : Palavra-passe opcional para validar Hash::check() num utilizador legado}
                            {--allow-non-empty : Permite executar mesmo quando as tabelas destino já contêm registos}
                            {--skip-conflicting-schedules : Ignora horários com conflito registando-os no relatório em vez de abortar}
                            {--report= : Caminho personalizado para guardar o relatório JSON da auditoria/migração}';

    protected $description = 'Audita e migra de forma controlada e não-destrutiva os dados da base MySQL legada (sghul) para o SGHUL Next Generation';

    public function __construct(
        private readonly LegacyMigrationService $migrationService
    ) {
        parent::__construct();
    }

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $allowNonEmpty = (bool) $this->option('allow-non-empty');
        $skipConflicting = (bool) $this->option('skip-conflicting-schedules');
        $samplePassword = $this->option('verify-hash-sample');
        $samplePassword = is_string($samplePassword) && $samplePassword !== '' ? $samplePassword : null;

        $legacy = DB::connection('legacy_mysql');
        $target = DB::connection('mysql');

        $this->info('A verificar ligações à base legada (apenas-leitura) e à base SGHUL Next Generation...');
        $legacy->getPdo();
        $target->getPdo();

        $result = $this->migrationService->migrate($legacy, $target, [
            'sample_password' => $samplePassword,
            'allow_non_empty' => $allowNonEmpty,
            'skip_conflicting_schedules' => $skipConflicting,
            'dry_run' => $dryRun,
        ]);

        $audit = $result['audit'];
        $reportPath = $this->resolveReportPath($this->option('report'));
        File::ensureDirectoryExists(dirname($reportPath));
        File::put($reportPath, json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));

        if (! empty($audit['counts'])) {
            $rows = [];
            foreach ($audit['counts'] as $table => $count) {
                $rows[] = [$table, $count];
            }
            $this->table(['Tabela Legada', 'Registos Encontrados'], $rows);
        }

        if ($samplePassword !== null) {
            $verified = $audit['hash_sample_verified'] ?? null;
            if (is_string($verified)) {
                $this->info("Verificação Hash::check() bem-sucedida para: {$verified}");
            } else {
                $this->warn('Aviso: nenhum utilizador legado correspondeu à palavra-passe de amostra fornecida.');
            }
        }

        foreach ($audit['warnings'] as $warning) {
            $this->warn("[{$warning['table']}] {$warning['message']}");
        }

        if (! $audit['compatible']) {
            $this->error('Incompatibilidades bloqueantes detectadas. Nenhuma alteração foi escrita na base de dados destino.');
            foreach ($audit['errors'] as $error) {
                $this->line(" - [{$error['table']} #{$error['record_id']}] ({$error['type']}): {$error['message']}");
            }
            $this->info("Relatório detalhado guardado em: {$reportPath}");

            return self::FAILURE;
        }

        if ($dryRun) {
            $this->info('Dry-run concluído com sucesso: dados, chaves estrangeiras, horários e hashes compatíveis.');
            $this->info("Relatório guardado em: {$reportPath}");

            return self::SUCCESS;
        }

        $migratedRows = [];
        foreach ($result['migrated_counts'] as $table => $count) {
            $migratedRows[] = [$table, $count];
        }
        $this->table(['Tabela Destino (sghul_ng)', 'Registos Migrados'], $migratedRows);
        $this->info('Migração concluída dentro de transacção atómica sem alterar a base de dados original.');
        $this->info("Relatório guardado em: {$reportPath}");

        return self::SUCCESS;
    }

    private function resolveReportPath(mixed $customPath): string
    {
        if (is_string($customPath) && trim($customPath) !== '') {
            return trim($customPath);
        }

        return storage_path('logs/sghul_legacy_migration_' . now()->format('Ymd_His') . '.json');
    }
}
