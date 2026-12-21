<?php

use Illuminate\Support\Facades\Route;

// A aplicação utiliza exclusivamente API REST em routes/api.php (/api/v1/*)
// e autenticação Sanctum SPA (/sanctum/csrf-cookie). Mantém-se apenas a raiz informativa.
Route::get('/', function () {
    return response()->json([
        'service' => config('app.name', 'SGHUL Next Generation'),
        'status' => 'ok',
        'api_prefix' => '/api/v1',
        'health_endpoint' => '/api/v1/health',
    ]);
});
