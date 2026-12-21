<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('institution_settings', function (Blueprint $table) {
            $table->unsignedSmallInteger('lesson_duration_minutes')
                ->default(45)
                ->change();
        });


    }

    public function down(): void
    {
        Schema::table('institution_settings', function (Blueprint $table) {
            $table->unsignedSmallInteger('lesson_duration_minutes')
                ->default(90)
                ->change();
        });
    }
};