<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('semester_id')->constrained('semesters')->restrictOnDelete();
            $table->foreignId('academic_class_id')->constrained('classes')->restrictOnDelete();
            $table->foreignId('subject_id')->constrained('subjects')->restrictOnDelete();
            $table->foreignId('teacher_id')->nullable()->constrained('teachers')->nullOnDelete();
            $table->unsignedTinyInteger('weekly_lessons');
            $table->timestamps();

            $table->unique(['semester_id', 'academic_class_id', 'subject_id'], 'uq_assignments_sem_class_subj');
            $table->index(['semester_id', 'teacher_id'], 'idx_assignments_sem_teacher');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('assignments');
    }
};
