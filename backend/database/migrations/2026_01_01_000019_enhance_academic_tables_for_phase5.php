<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('departments', function (Blueprint $table) {
            $table->boolean('is_active')->default(true)->after('name')->index();
        });

        Schema::table('courses', function (Blueprint $table) {
            $table->boolean('is_active')->default(true)->after('duration_years')->index();
        });

        Schema::table('subjects', function (Blueprint $table) {
            $table->foreignId('course_id')
                ->nullable()
                ->after('department_id')
                ->constrained('courses')
                ->nullOnDelete();
            $table->index(['course_id', 'name'], 'idx_subjects_course_name');
        });

        Schema::table('rooms', function (Blueprint $table) {
            $table->string('name', 120)->nullable()->after('code');
            $table->boolean('is_available')->default(true)->after('type')->index();
        });

        Schema::table('semesters', function (Blueprint $table) {
            $table->string('academic_year', 20)->nullable()->after('name')->index();
            $table->date('start_date')->nullable()->after('academic_year');
            $table->date('end_date')->nullable()->after('start_date');
        });
    }

    public function down(): void
    {
        Schema::table('semesters', function (Blueprint $table) {
            $table->dropColumn(['academic_year', 'start_date', 'end_date']);
        });

        Schema::table('rooms', function (Blueprint $table) {
            $table->dropColumn(['name', 'is_available']);
        });

        Schema::table('subjects', function (Blueprint $table) {
            $table->dropForeign(['course_id']);
            $table->dropIndex('idx_subjects_course_name');
            $table->dropColumn('course_id');
        });

        Schema::table('courses', function (Blueprint $table) {
            $table->dropColumn('is_active');
        });

        Schema::table('departments', function (Blueprint $table) {
            $table->dropColumn('is_active');
        });
    }
};
