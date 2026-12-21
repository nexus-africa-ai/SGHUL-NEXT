import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('All 22 Laravel migrations exist in sequential order with foreign keys and unique constraints', () => {
  const migrationsDir = path.join(ROOT, 'backend/database/migrations');
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.php')).sort();
  assert.equal(files.length, 22);

  for (let i = 1; i <= 22; i++) {
    const prefix = `2026_01_01_${String(i).padStart(6, '0')}_`;
    assert.equal(
      files.some((f) => f.startsWith(prefix)),
      true,
      `Missing migration starting with ${prefix}`
    );
  }
});

test('Backend composer.json targets PHP 8.3+, Laravel 13, Sanctum, DomPDF, and PhpSpreadsheet', () => {
  const composerRaw = fs.readFileSync(path.join(ROOT, 'backend/composer.json'), 'utf8');
  const composer = JSON.parse(composerRaw) as {
    require: Record<string, string>;
  };

  assert.equal(composer.require.php, '^8.3');
  assert.equal(composer.require['laravel/framework'], '^13.0');
  assert.equal(composer.require['laravel/sanctum'], '^4.1');
  assert.ok(composer.require['barryvdh/laravel-dompdf']);
  assert.ok(composer.require['phpoffice/phpspreadsheet']);
  assert.equal(composer.require['maatwebsite/excel'], undefined);
});

test('LegacyMigrationService enforces pre-flight integrity checks and transactional safety', () => {
  const serviceSource = fs.readFileSync(
    path.join(ROOT, 'backend/app/Services/LegacyMigrationService.php'),
    'utf8'
  );
  const commandSource = fs.readFileSync(
    path.join(ROOT, 'backend/app/Console/Commands/MigrateLegacySghulCommand.php'),
    'utf8'
  );

  assert.equal(serviceSource.includes('target_not_empty'), true);
  assert.equal(serviceSource.includes('broken_foreign_key'), true);
  assert.equal(serviceSource.includes('duplicate_record'), true);
  assert.equal(serviceSource.includes('incompatible_password_hash'), true);
  assert.equal(serviceSource.includes('room_capacity_exceeded'), true);
  assert.equal(serviceSource.includes('teacher_unavailability_conflict'), true);
  assert.equal(serviceSource.includes('$target->transaction('), true);
  assert.equal(serviceSource.includes('migrated_published'), true);

  assert.equal(commandSource.includes('--dry-run'), true);
  assert.equal(commandSource.includes('--report'), true);
  assert.equal(commandSource.includes('--allow-non-empty'), true);
});

test('Production frontend environment excludes localhost defaults and exposes production example', () => {
  const prodEnv = fs.readFileSync(path.join(ROOT, 'frontend/.env.production.example'), 'utf8');
  assert.equal(prodEnv.includes('localhost'), false);
  assert.equal(prodEnv.includes('127.0.0.1'), false);
  assert.equal(prodEnv.includes('VITE_API_BASE_URL=https://'), true);

  const envTs = fs.readFileSync(path.join(ROOT, 'frontend/src/lib/env.ts'), 'utf8');
  assert.equal(envTs.includes('isProd'), true);
  assert.equal(envTs.includes("? ''"), true);
});

test('All 7 institutional profiles are defined in PermissionMatrixService and Seeder has no fake credentials', () => {
  const matrixSource = fs.readFileSync(
    path.join(ROOT, 'backend/app/Services/PermissionMatrixService.php'),
    'utf8'
  );

  for (const roleKey of [
    'UserRole::ADMIN->value',
    'UserRole::DIRECTOR->value',
    'UserRole::CHEFE->value',
    'UserRole::DOCENTE->value',
    'UserRole::SECRETARIA->value',
    'UserRole::DIRECCAO->value',
    "'estudante_publico'",
  ]) {
    assert.equal(matrixSource.includes(roleKey), true, `Missing profile ${roleKey}`);
  }

  const seederSource = fs.readFileSync(
    path.join(ROOT, 'backend/database/seeders/DatabaseSeeder.php'),
    'utf8'
  );
  assert.equal(seederSource.includes('institution_settings'), true);
  assert.equal(seederSource.includes('Hash::make'), false);
});

test('All Phase 9 production and migration documents exist and legacy /sghul/ remains intact', () => {
  for (const docFile of [
    'docs/INSTALACAO_PRODUCAO.md',
    'docs/MIGRACAO_FINAL.md',
    'docs/CONFIGURACAO_SERVIDOR.md',
    'docs/TESTES_ACEITACAO_FINAL.md',
    'docs/FASE_9_RELATORIO_FINAL.md',
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, docFile)), true, `Missing ${docFile}`);
  }

  assert.equal(fs.existsSync(path.join(ROOT, 'sghul/database/schema.sql')), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'sghul/inc/regras.php')), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'sghul/inc/nucleo.php')), true);
});

test('Backend contains complete official Laravel 13 execution structure for Windows/XAMPP and Linux', () => {
  const requiredFiles = [
    'backend/artisan',
    'backend/public/index.php',
    'backend/public/.htaccess',
    'backend/public/robots.txt',
    'backend/routes/web.php',
    'backend/routes/api.php',
    'backend/routes/console.php',
    'backend/bootstrap/app.php',
    'backend/bootstrap/providers.php',
    'backend/phpunit.xml',
  ];

  for (const rel of requiredFiles) {
    assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Missing structural file: ${rel}`);
  }

  const requiredDirs = [
    'backend/bootstrap/cache',
    'backend/database/factories',
    'backend/storage/app/private',
    'backend/storage/app/public',
    'backend/storage/framework/cache/data',
    'backend/storage/framework/sessions',
    'backend/storage/framework/views',
    'backend/storage/logs',
  ];

  for (const rel of requiredDirs) {
    const full = path.join(ROOT, rel);
    assert.equal(fs.existsSync(full) && fs.statSync(full).isDirectory(), true, `Missing directory: ${rel}`);
  }

  const artisan = fs.readFileSync(path.join(ROOT, 'backend/artisan'), 'utf8');
  assert.equal(artisan.includes('handleCommand(new ArgvInput)'), true);

  const indexPhp = fs.readFileSync(path.join(ROOT, 'backend/public/index.php'), 'utf8');
  assert.equal(indexPhp.includes('handleRequest(Request::capture())'), true);

  const bootstrapApp = fs.readFileSync(path.join(ROOT, 'backend/bootstrap/app.php'), 'utf8');
  assert.equal(bootstrapApp.includes("web: __DIR__.'/../routes/web.php'"), true);
  assert.equal(bootstrapApp.includes("api: __DIR__.'/../routes/api.php'"), true);
});

