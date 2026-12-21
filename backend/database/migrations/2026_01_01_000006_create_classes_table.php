<?php

use App\Enums\Regime;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('classes', function (Blueprint $table) {
            $table->id();
            $table->string('code', 20)->unique();
            $table->foreignId('course_id')->constrained('courses')->restrictOnDelete();
            $table->unsignedTinyInteger('year');
            $table->enum('regime', Regime::values());
            $table->unsignedSmallInteger('student_count')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['course_id', 'year', 'regime'], 'idx_classes_course_year_regime');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('classes');
    }
};
