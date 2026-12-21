<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('schedule_generation_runs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('semester_id')->constrained('semesters')->cascadeOnDelete();
            $table->foreignId('course_id')->nullable()->constrained('courses')->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('regime', 20)->nullable();
            $table->string('mode', 20)->default('missing_only');
            $table->boolean('preview_only')->default(true);
            $table->string('status', 20)->default('queued')->index();
            $table->unsignedInteger('total_lessons')->default(0);
            $table->unsignedInteger('placed_lessons')->default(0);
            $table->unsignedInteger('unplaced_lessons')->default(0);
            $table->decimal('quality_score', 5, 2)->nullable();
            $table->json('quality_metrics')->nullable();
            $table->json('diagnostics')->nullable();
            $table->longText('proposed_schedules')->nullable();
            $table->text('error_message')->nullable();
            $table->timestamp('applied_at')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();

            $table->index(['semester_id', 'course_id', 'status'], 'idx_sgr_sem_course_status');
            $table->index(['user_id', 'created_at'], 'idx_sgr_user_created');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('schedule_generation_runs');
    }
};
