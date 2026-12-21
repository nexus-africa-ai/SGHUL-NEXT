<?php

namespace Tests\Feature;

use App\Enums\PublicationStatus;
use App\Services\LegacyMigrationService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use PDO;
use Tests\TestCase;

class Phase9MigrationAndProductionTest extends TestCase
{
    private function makeInMemoryLegacyConnection(): \Illuminate\Database\SQLiteConnection
    {
        $pdo = new PDO('sqlite::memory:');
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

        $pdo->exec('
            CREATE TABLE departamento (id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE);
            CREATE TABLE curso (id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, id_departamento INTEGER NOT NULL, duracao INTEGER NOT NULL);
            CREATE TABLE docente (id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, contacto TEXT, email TEXT, categoria TEXT, id_departamento INTEGER NOT NULL);
            CREATE TABLE disciplina (id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, id_departamento INTEGER NOT NULL, carga_horaria INTEGER NOT NULL);
            CREATE TABLE sala (id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, capacidade INTEGER NOT NULL, localizacao TEXT, tipo TEXT NOT NULL);
            CREATE TABLE turma (id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, id_curso INTEGER NOT NULL, ano INTEGER NOT NULL, regime TEXT NOT NULL, num_alunos INTEGER NOT NULL);
            CREATE TABLE periodo (id INTEGER PRIMARY KEY, dia INTEGER NOT NULL, hora_inicio TEXT NOT NULL, hora_fim TEXT NOT NULL, regime TEXT NOT NULL);
            CREATE TABLE semestre (id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE, activo INTEGER NOT NULL);
            CREATE TABLE utilizador (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE, senha TEXT NOT NULL, perfil TEXT NOT NULL, activo INTEGER NOT NULL, id_curso INTEGER, id_departamento INTEGER, id_docente INTEGER);
            CREATE TABLE atribuicao (id INTEGER PRIMARY KEY, id_semestre INTEGER NOT NULL, id_turma INTEGER NOT NULL, id_disciplina INTEGER NOT NULL, id_docente INTEGER, aulas_semana INTEGER NOT NULL);
            CREATE TABLE horario (id INTEGER PRIMARY KEY, id_semestre INTEGER NOT NULL, id_atribuicao INTEGER NOT NULL, id_turma INTEGER NOT NULL, id_docente INTEGER NOT NULL, id_sala INTEGER NOT NULL, id_periodo INTEGER NOT NULL);
            CREATE TABLE indisponivel (id_docente INTEGER NOT NULL, id_periodo INTEGER NOT NULL, PRIMARY KEY (id_docente, id_periodo));
            CREATE TABLE publicacao (id_semestre INTEGER NOT NULL, id_curso INTEGER NOT NULL, quando TEXT NOT NULL, PRIMARY KEY (id_semestre, id_curso));
            CREATE TABLE tentativa (chave TEXT NOT NULL, quando INTEGER NOT NULL);
        ');

        return new \Illuminate\Database\SQLiteConnection($pdo, 'sghul');
    }

    private function seedValidLegacyData(Connection $legacy): void
    {
        $hash = password_hash('LegacyPass2026!', PASSWORD_BCRYPT);

        $legacy->table('departamento')->insert(['id' => 10, 'nome' => 'Informática']);
        $legacy->table('curso')->insert(['id' => 20, 'codigo' => 'LEI', 'nome' => 'Engenharia Informática', 'id_departamento' => 10, 'duracao' => 4]);
        $legacy->table('docente')->insert(['id' => 30, 'codigo' => 'DOC30', 'nome' => 'Prof. Carlos Sitoe', 'contacto' => '840000001', 'email' => 'csitoe@unilicungo.ac.mz', 'categoria' => 'Assistente', 'id_departamento' => 10]);
        $legacy->table('disciplina')->insert(['id' => 40, 'codigo' => 'ALG1', 'nome' => 'Algoritmos', 'id_departamento' => 10, 'carga_horaria' => 4]);
        $legacy->table('sala')->insert(['id' => 50, 'codigo' => 'B201', 'capacidade' => 45, 'localizacao' => 'Bloco B', 'tipo' => 'Laboratorio']);
        $legacy->table('turma')->insert(['id' => 60, 'codigo' => 'LEI1L', 'id_curso' => 20, 'ano' => 1, 'regime' => 'laboral', 'num_alunos' => 40]);
        $legacy->table('periodo')->insert(['id' => 70, 'dia' => 0, 'hora_inicio' => '07:00:00', 'hora_fim' => '08:30:00', 'regime' => 'laboral']);
        $legacy->table('semestre')->insert(['id' => 80, 'nome' => '1.º Semestre 2027', 'activo' => 1]);
        $legacy->table('utilizador')->insert([
            'id' => 90,
            'nome' => 'Prof. Carlos Sitoe',
            'email' => 'CSitoe@unilicungo.ac.mz',
            'senha' => $hash,
            'perfil' => 'docente',
            'activo' => 1,
            'id_curso' => null,
            'id_departamento' => null,
            'id_docente' => 30,
        ]);
        $legacy->table('atribuicao')->insert([
            'id' => 100,
            'id_semestre' => 80,
            'id_turma' => 60,
            'id_disciplina' => 40,
            'id_docente' => 30,
            'aulas_semana' => 2,
        ]);
        $legacy->table('horario')->insert([
            'id' => 110,
            'id_semestre' => 80,
            'id_atribuicao' => 100,
            'id_turma' => 60,
            'id_docente' => 30,
            'id_sala' => 50,
            'id_periodo' => 70,
        ]);
        $legacy->table('publicacao')->insert([
            'id_semestre' => 80,
            'id_curso' => 20,
            'quando' => '2027-02-01 10:00:00',
        ]);
        $legacy->table('tentativa')->insert([
            'chave' => '127.0.0.1|teste',
            'quando' => time(),
        ]);
    }

    public function test_legacy_migration_aborts_without_writes_when_incompatibilities_exist(): void
    {
        $legacy = $this->makeInMemoryLegacyConnection();
        $this->seedValidLegacyData($legacy);

        // Introduzir falha: horário com docente inexistente e sala insuficiente
        $legacy->table('turma')->where('id', 60)->update(['num_alunos' => 80]);
        $legacy->table('utilizador')->insert([
            'id' => 91,
            'nome' => 'Inválido',
            'email' => 'invalido@unilicungo.ac.mz',
            'senha' => 'not-a-valid-hash',
            'perfil' => 'admin',
            'activo' => 1,
        ]);

        $service = app(LegacyMigrationService::class);
        $result = $service->migrate($legacy, DB::connection(), [
            'allow_non_empty' => true,
            'dry_run' => false,
        ]);

        $this->assertFalse($result['migrated']);
        $this->assertFalse($result['audit']['compatible']);
        $errorTypes = array_column($result['audit']['errors'], 'type');
        $this->assertContains('incompatible_password_hash', $errorTypes);
        $this->assertContains('room_capacity_exceeded', $errorTypes);

        // Nenhuma tabela destino deve ter sido populada
        $this->assertSame(0, DB::table('departments')->count());
        $this->assertSame(0, DB::table('users')->count());
        $this->assertSame(0, DB::table('schedules')->count());
    }

    public function test_legacy_migration_preserves_ids_hashes_and_creates_initial_version_snapshot(): void
    {
        $legacy = $this->makeInMemoryLegacyConnection();
        $this->seedValidLegacyData($legacy);

        $service = app(LegacyMigrationService::class);
        $result = $service->migrate($legacy, DB::connection(), [
            'sample_password' => 'LegacyPass2026!',
            'allow_non_empty' => true,
            'dry_run' => false,
        ]);

        $this->assertTrue($result['migrated']);
        $this->assertTrue($result['audit']['compatible']);
        $this->assertSame('CSitoe@unilicungo.ac.mz', $result['audit']['hash_sample_verified']);
        $this->assertSame(1, $result['migrated_counts']['users']);
        $this->assertSame(1, $result['migrated_counts']['schedules']);
        $this->assertSame(1, $result['migrated_counts']['schedule_versions']);

        // Preserva ID e hash compatível com Laravel Hash::check()
        $user = DB::table('users')->where('id', 90)->first();
        $this->assertNotNull($user);
        $this->assertSame('csitoe@unilicungo.ac.mz', $user->email);
        $this->assertTrue(Hash::check('LegacyPass2026!', $user->password));

        // Normalização de sala e semestre
        $room = DB::table('rooms')->where('id', 50)->first();
        $this->assertSame('Laboratório', $room->type);
        $this->assertSame('B201 — Bloco B', $room->name);

        $semester = DB::table('semesters')->where('id', 80)->first();
        $this->assertSame('2027', $semester->academic_year);

        // Publicação preservada e snapshot v1 criado
        $pub = DB::table('schedule_publications')->where('semester_id', 80)->where('course_id', 20)->first();
        $this->assertSame(PublicationStatus::PUBLISHED->value, $pub->status);
        $this->assertSame(1, (int) $pub->current_version_number);

        $version = DB::table('schedule_versions')->where('semester_id', 80)->where('course_id', 20)->first();
        $this->assertSame('migrated_published', $version->action_type);
        $this->assertStringContainsString('"id":110', (string) $version->snapshot_payload);
    }

    public function test_production_health_endpoint_database_seeder_and_password_reset_url(): void
    {
        $this->getJson('/api/v1/health')
            ->assertOk()
            ->assertJson([
                'status' => 'ok',
                'version' => 'v1',
                'database' => 'connected',
            ]);

        // DatabaseSeeder é idempotente e não cria contas fictícias
        (new DatabaseSeeder())->run();
        (new DatabaseSeeder())->run();
        $this->assertSame(1, DB::table('institution_settings')->count());
        $this->assertSame(0, DB::table('users')->count());

        // Link de recuperação aponta para o frontend SPA
        $fakeUser = new class {
            public function getEmailForPasswordReset(): string
            {
                return 'docente@unilicungo.ac.mz';
            }
        };
        $resetUrl = (ResetPassword::$createUrlCallback)($fakeUser, 'tok123');
        $this->assertStringContainsString('/redefinir-senha?token=tok123', $resetUrl);
        $this->assertStringContainsString('email=docente%40unilicungo.ac.mz', $resetUrl);
    }
}
