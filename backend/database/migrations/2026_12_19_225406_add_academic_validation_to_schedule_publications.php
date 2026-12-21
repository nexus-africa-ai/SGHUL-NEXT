<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('schedule_publications', function (Blueprint $table) {
            $table->foreignId('academically_validated_by')
                ->nullable()
                ->after('submitted_at')
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamp('academically_validated_at')
                ->nullable()
                ->after('academically_validated_by');
        });

        // MariaDB: adicionar o novo estado aos ENUMs.
        // SQLite: os estados são armazenados como texto, sem necessidade
        // de alterar a definição da coluna.
        if (DB::getDriverName() === 'mysql') {
            DB::statement("
                ALTER TABLE schedule_publications
                MODIFY status ENUM(
                    'draft',
                    'in_validation',
                    'academically_validated',
                    'approved',
                    'published',
                    'archived'
                ) NOT NULL DEFAULT 'draft'
            ");

            DB::statement("
                ALTER TABLE schedule_versions
                MODIFY status ENUM(
                    'draft',
                    'in_validation',
                    'academically_validated',
                    'approved',
                    'published',
                    'archived'
                ) NOT NULL
            ");
        }
    }

    public function down(): void
    {
        $publicationsUsingNewStatus = DB::table('schedule_publications')
            ->where('status', 'academically_validated')
            ->exists();

        $versionsUsingNewStatus = DB::table('schedule_versions')
            ->where('status', 'academically_validated')
            ->exists();

        if ($publicationsUsingNewStatus || $versionsUsingNewStatus) {
            throw new RuntimeException(
                'Não é possível reverter: existem registos com estado academically_validated.'
            );
        }

        if (DB::getDriverName() === 'mysql') {
            DB::statement("
                ALTER TABLE schedule_publications
                MODIFY status ENUM(
                    'draft',
                    'in_validation',
                    'approved',
                    'published',
                    'archived'
                ) NOT NULL DEFAULT 'draft'
            ");

            DB::statement("
                ALTER TABLE schedule_versions
                MODIFY status ENUM(
                    'draft',
                    'in_validation',
                    'approved',
                    'published',
                    'archived'
                ) NOT NULL
            ");
        }

        Schema::table('schedule_publications', function (Blueprint $table) {
            $table->dropForeign(['academically_validated_by']);

            $table->dropColumn([
                'academically_validated_by',
                'academically_validated_at',
            ]);
        });
    }
};