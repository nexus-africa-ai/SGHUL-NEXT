<?php

use App\Enums\RoomType;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subjects', function (Blueprint $table) {
            $table->id();
            $table->string('code', 20)->unique();
            $table->string('name', 120);
            $table->foreignId('department_id')->constrained('departments')->restrictOnDelete();
            $table->unsignedTinyInteger('weekly_hours')->default(2);
            $table->enum('required_room_type', RoomType::values())->default(RoomType::SALA_AULA->value);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['department_id', 'name'], 'idx_subjects_department_name');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subjects');
    }
};
