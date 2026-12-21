<?php

namespace App\Jobs;

use App\Models\ScheduleGenerationRun;
use App\Services\ScheduleExecutionService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class GenerateScheduleJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;
    public int $timeout = 120;

    public function __construct(
        public readonly int $runId,
        public readonly bool $replaceExisting = false
    ) {
    }

    public function handle(ScheduleExecutionService $executionService): void
    {
        $run = ScheduleGenerationRun::query()->find($this->runId);
        if (! $run) {
            return;
        }

        $executionService->executeRun(
            run: $run,
            replaceExisting: $this->replaceExisting,
            actor: $run->user
        );
    }

    public function failed(Throwable $exception): void
    {
        $run = ScheduleGenerationRun::query()->find($this->runId);
        if (! $run || in_array($run->status, ['completed', 'partial', 'failed'], true)) {
            return;
        }

        $run->update([
            'status' => 'failed',
            'error_message' => mb_substr($exception->getMessage(), 0, 1000),
            'finished_at' => now(),
        ]);
    }
}
