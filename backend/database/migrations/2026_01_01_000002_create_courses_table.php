<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('courses', function (Blueprint $table) {
            $table->id();
            $table->string('code', 20)->unique();
            $table->string('name', 120);
            $table->foreignId('department_id')->constrained('departments')->restrictOnDelete();
            $table->unsignedTinyInteger('duration_years')->default(4);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['department_id', 'name'], 'idx_courses_department_name');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('courses');
    }
};
