<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('institution_settings', function (Blueprint $table) {
            $table->id();
            $table->string('institution_name', 160)->default('Universidade Licungo');
            $table->string('system_name', 160)->default('SGHUL Next Generation');
            $table->string('slogan', 200)->default('Gestão Inteligente. Horários Eficientes. Universidade Conectada.');
            $table->string('academic_year_default', 20)->default('2027');
            $table->unsignedSmallInteger('lesson_duration_minutes')->default(90);
            $table->unsignedSmallInteger('min_break_minutes')->default(15);
            $table->timestamps();
        });

        DB::table('institution_settings')->insert([
            'institution_name' => 'Universidade Licungo',
            'system_name' => 'SGHUL Next Generation',
            'slogan' => 'Gestão Inteligente. Horários Eficientes. Universidade Conectada.',
            'academic_year_default' => '2027',
            'lesson_duration_minutes' => 90,
            'min_break_minutes' => 15,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('institution_settings');
    }
};
