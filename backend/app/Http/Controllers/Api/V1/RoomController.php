<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Academic\StoreRoomRequest;
use App\Http\Requests\Academic\UpdateRoomRequest;
use App\Models\Room;
use App\Services\AcademicStructureService;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RoomController extends BaseApiController
{
    public function __construct(
        private readonly AcademicStructureService $structure,
        private readonly AuditService $audit
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Room::class);

        $query = Room::query()->withCount('schedules');

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('code', 'like', "%{$search}%")
                    ->orWhere('name', 'like', "%{$search}%")
                    ->orWhere('location', 'like', "%{$search}%");
            });
        }

        if ($type = trim((string) $request->query('type', ''))) {
            $query->where('type', $type);
        }

        if ($request->has('is_available') && $request->query('is_available') !== '') {
            $query->where('is_available', filter_var($request->query('is_available'), FILTER_VALIDATE_BOOLEAN));
        }

        $perPage = min(100, max(5, $request->integer('per_page', 15)));
        $paginator = $query->orderBy('code')->paginate($perPage);

        return response()->json([
            'data' => $paginator->items(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function store(StoreRoomRequest $request): JsonResponse
    {
        $this->authorize('manage', Room::class);
        $validated = $request->validated();

        $room = Room::create([
            'code' => strtoupper(trim($validated['code'])),
            'name' => !empty($validated['name']) ? trim($validated['name']) : null,
            'capacity' => (int) $validated['capacity'],
            'location' => !empty($validated['location']) ? trim($validated['location']) : null,
            'type' => $validated['type'],
            'is_available' => array_key_exists('is_available', $validated) ? (bool) $validated['is_available'] : true,
        ]);

        $this->audit->record(
            'room.created',
            Room::class,
            $room->id,
            null,
            $room->only(['code', 'name', 'capacity', 'location', 'type', 'is_available']),
            $request->user(),
            $request
        );

        return response()->json([
            'data' => $room->loadCount('schedules'),
            'message' => 'Sala registada com sucesso.',
        ], 201);
    }

    public function show(Room $room): JsonResponse
    {
        $this->authorize('viewAny', Room::class);

        return response()->json([
            'data' => $room->loadCount('schedules'),
        ]);
    }

    public function update(UpdateRoomRequest $request, Room $room): JsonResponse
    {
        $this->authorize('manage', Room::class);
        $validated = $request->validated();
        $old = $room->only(['code', 'name', 'capacity', 'location', 'type', 'is_available']);

        $payload = [
            'code' => strtoupper(trim($validated['code'])),
            'name' => !empty($validated['name']) ? trim($validated['name']) : null,
            'capacity' => (int) $validated['capacity'],
            'location' => !empty($validated['location']) ? trim($validated['location']) : null,
            'type' => $validated['type'],
            'is_available' => array_key_exists('is_available', $validated)
                ? (bool) $validated['is_available']
                : $room->is_available,
        ];

        $room->update($payload);

        $this->audit->record('room.updated', Room::class, $room->id, $old, $payload, $request->user(), $request);

        return response()->json([
            'data' => $room->fresh()->loadCount('schedules'),
            'message' => 'Sala actualizada com sucesso.',
        ]);
    }

    public function toggleAvailable(Request $request, Room $room): JsonResponse
    {
        $this->authorize('manage', Room::class);
        $isAvailable = $request->boolean('is_available', !$room->is_available);
        $old = ['is_available' => $room->is_available];

        $room->update(['is_available' => $isAvailable]);

        $this->audit->record(
            $isAvailable ? 'room.enabled' : 'room.disabled',
            Room::class,
            $room->id,
            $old,
            ['is_available' => $isAvailable],
            $request->user(),
            $request
        );

        return response()->json([
            'data' => $room->fresh()->loadCount('schedules'),
            'message' => $isAvailable ? 'Sala marcada como disponível.' : 'Sala marcada como indisponível.',
        ]);
    }

    public function destroy(Request $request, Room $room): JsonResponse
    {
        $this->authorize('manage', Room::class);
        $this->structure->ensureRoomCanBeDeleted($room);

        $snapshot = $room->only(['code', 'name', 'capacity', 'type']);
        $id = $room->id;
        $room->delete();

        $this->audit->record('room.deleted', Room::class, $id, $snapshot, null, $request->user(), $request);

        return response()->json([
            'message' => 'Sala eliminada com sucesso.',
        ]);
    }
}
