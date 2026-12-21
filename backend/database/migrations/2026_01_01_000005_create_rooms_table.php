<?php

use App\Enums\RoomType;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rooms', function (Blueprint $table) {
            $table->id();
            $table->string('code', 20)->unique();
            $table->unsignedSmallInteger('capacity');
            $table->string('location', 120)->nullable();
            $table->enum('type', RoomType::values())->default(RoomType::SALA_AULA->value);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['type', 'capacity'], 'idx_rooms_type_capacity');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rooms');
    }
};
