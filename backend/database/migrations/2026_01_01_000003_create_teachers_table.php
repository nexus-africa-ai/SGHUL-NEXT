<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('teachers', function (Blueprint $table) {
            $table->id();
            $table->string('code', 20)->unique();
            $table->string('name', 120);
            $table->string('phone', 40)->nullable();
            $table->string('email', 120)->nullable();
            $table->string('category', 80)->nullable();
            $table->foreignId('department_id')->constrained('departments')->restrictOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['department_id', 'name'], 'idx_teachers_department_name');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('teachers');
    }
};
