<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('schedule_publications', function (Blueprint $table) {
            $table->foreignId('rejected_by')->nullable()->after('approved_at')->constrained('users')->nullOnDelete();
            $table->timestamp('rejected_at')->nullable()->after('rejected_by');
            $table->text('rejection_reason')->nullable()->after('rejected_at');
            $table->unsignedInteger('current_version_number')->default(0)->after('archived_at');
            $table->decimal('quality_score', 5, 2)->nullable()->after('current_version_number');
        });

        Schema::table('schedule_versions', function (Blueprint $table) {
            $table->string('action_type', 40)->nullable()->after('status');
            $table->json('quality_metrics')->nullable()->after('snapshot_payload');
        });

        Schema::table('institution_settings', function (Blueprint $table) {
            $table->boolean('public_teacher_search_enabled')->default(false)->after('min_break_minutes');
        });
    }

    public function down(): void
    {
        Schema::table('institution_settings', function (Blueprint $table) {
            $table->dropColumn('public_teacher_search_enabled');
        });

        Schema::table('schedule_versions', function (Blueprint $table) {
            $table->dropColumn(['action_type', 'quality_metrics']);
        });

        Schema::table('schedule_publications', function (Blueprint $table) {
            $table->dropForeign(['rejected_by']);
            $table->dropColumn([
                'rejected_by',
                'rejected_at',
                'rejection_reason',
                'current_version_number',
                'quality_score',
            ]);
        });
    }
};
