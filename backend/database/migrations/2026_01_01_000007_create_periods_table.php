<?php

use App\Enums\Regime;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('periods', function (Blueprint $table) {
            $table->id();
            $table->unsignedTinyInteger('day_of_week'); // 0 = Segunda-feira ... 5 = Sábado
            $table->time('start_time');
            $table->time('end_time');
            $table->enum('regime', Regime::values());
            $table->timestamps();

            $table->unique(['day_of_week', 'start_time', 'regime'], 'uq_periods_day_start_regime');
            $table->index(['regime', 'day_of_week', 'start_time'], 'idx_periods_regime_day_start');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('periods');
    }
};
