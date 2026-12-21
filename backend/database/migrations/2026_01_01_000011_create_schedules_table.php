<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('schedules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('semester_id')->constrained('semesters')->restrictOnDelete();
            $table->foreignId('assignment_id')->constrained('assignments')->restrictOnDelete();
            $table->foreignId('academic_class_id')->constrained('classes')->restrictOnDelete();
            $table->foreignId('teacher_id')->constrained('teachers')->restrictOnDelete();
            $table->foreignId('room_id')->constrained('rooms')->restrictOnDelete();
            $table->foreignId('period_id')->constrained('periods')->restrictOnDelete();
            $table->timestamps();

            // Integridade estrutural obrigatória ao nível do motor MySQL/MariaDB
            $table->unique(['semester_id', 'period_id', 'teacher_id'], 'uq_schedule_teacher');
            $table->unique(['semester_id', 'period_id', 'academic_class_id'], 'uq_schedule_class');
            $table->unique(['semester_id', 'period_id', 'room_id'], 'uq_schedule_room');

            $table->index(['semester_id', 'academic_class_id'], 'idx_schedules_sem_class');
            $table->index(['semester_id', 'teacher_id'], 'idx_schedules_sem_teacher');
            $table->index(['semester_id', 'room_id'], 'idx_schedules_sem_room');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('schedules');
    }
};
