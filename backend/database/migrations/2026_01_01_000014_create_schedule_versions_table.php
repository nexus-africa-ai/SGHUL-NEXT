<?php

use App\Enums\PublicationStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('schedule_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('semester_id')->constrained('semesters')->cascadeOnDelete();
            $table->foreignId('course_id')->constrained('courses')->cascadeOnDelete();
            $table->unsignedInteger('version_number');
            $table->enum('status', PublicationStatus::values());
            $table->json('snapshot_payload');
            $table->string('change_summary', 255);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['semester_id', 'course_id', 'version_number'], 'uq_schedule_version_num');
            $table->index(['semester_id', 'course_id', 'created_at'], 'idx_schedule_versions_lookup');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('schedule_versions');
    }
};
