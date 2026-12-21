<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DatabaseSeeder extends Seeder
{
    /**
     * Inicialização segura de produção (idempotente e sem credenciais fictícias).
     */
    public function run(): void
    {
        if ((int) DB::table('institution_settings')->count() === 0) {
            DB::table('institution_settings')->insert([
                'institution_name' => 'Universidade Licungo',
                'system_name' => 'SGHUL Next Generation',
                'slogan' => 'Gestão Inteligente. Horários Eficientes. Universidade Conectada.',
                'academic_year_default' => date('Y'),
                'lesson_duration_minutes' => 45,
                'min_break_minutes' => 15,
                'public_teacher_search_enabled' => false,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }
}
