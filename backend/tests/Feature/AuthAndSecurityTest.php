<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class AuthAndSecurityTest extends TestCase
{
    public function test_valid_login_with_legacy_bcrypt_hash_succeeds_and_audits(): void
    {
        // Simula hash gerado no sistema legado PHP (password_hash(..., PASSWORD_DEFAULT))
        $legacyHash = password_hash('demo12345', PASSWORD_BCRYPT);

        $user = User::create([
            'name' => 'Administrador Teste',
            'email' => 'admin@unilicungo.ac.mz',
            'password' => $legacyHash,
            'role' => UserRole::ADMIN->value,
            'is_active' => true,
        ]);

        $response = $this->withHeader('Referer', 'http://localhost:3000')
            ->postJson('/api/v1/auth/login', [
                'email' => 'admin@unilicungo.ac.mz',
                'password' => 'demo12345',
            ]);

        $response->assertOk()
            ->assertJsonPath('data.email', 'admin@unilicungo.ac.mz')
            ->assertJsonPath('data.role', 'admin')
            ->assertJsonStructure(['data' => ['id', 'name', 'email', 'role', 'permissions']]);

        $this->assertAuthenticatedAs($user);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $user->id,
            'action' => 'auth.login',
        ]);
    }

    public function test_invalid_login_triggers_progressive_lockout(): void
    {
        User::create([
            'name' => 'Docente Teste',
            'email' => 'docente@unilicungo.ac.mz',
            'password' => Hash::make('SenhaSegura123'),
            'role' => UserRole::DOCENTE->value,
            'is_active' => true,
        ]);

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => 'docente@unilicungo.ac.mz',
                'password' => 'SenhaErrada',
            ])->assertStatus(422);
        }

        // 6.ª tentativa mesmo com senha correcta fica bloqueada temporariamente
        $locked = $this->postJson('/api/v1/auth/login', [
            'email' => 'docente@unilicungo.ac.mz',
            'password' => 'SenhaSegura123',
        ]);

        $locked->assertStatus(422)
            ->assertJsonValidationErrors(['email']);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'auth.locked_out',
        ]);
    }

    public function test_inactive_user_cannot_login_and_existing_session_is_rejected(): void
    {
        $user = User::create([
            'name' => 'Conta Inactiva',
            'email' => 'inactivo@unilicungo.ac.mz',
            'password' => Hash::make('SenhaSegura123'),
            'role' => UserRole::SECRETARIA->value,
            'is_active' => false,
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'inactivo@unilicungo.ac.mz',
            'password' => 'SenhaSegura123',
        ])->assertStatus(422);

        // Mesmo que exista sessão/token prévio, o middleware active bloqueia
        $this->actingAs($user)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);
    }

    public function test_stateful_mutation_without_csrf_token_is_rejected(): void
    {
        $this->assertSame(
            \Illuminate\Foundation\Http\Middleware\PreventRequestForgery::class,
            config('sanctum.middleware.validate_csrf_token')
        );

        $request = \Illuminate\Http\Request::create(
            '/api/v1/auth/logout',
            'POST',
            [],
            [],
            [],
            [
                'HTTP_ORIGIN' => 'http://localhost:3000',
                'HTTP_REFERER' => 'http://localhost:3000',
            ]
        );

        $session = app('session')->driver();
        $session->start();

        $request->setLaravelSession($session);

        $middleware = new class(app(), app(\Illuminate\Contracts\Encryption\Encrypter::class)) extends \Illuminate\Foundation\Http\Middleware\PreventRequestForgery {
            protected function runningUnitTests()
            {
                return false;
            }
        };

        $this->expectException(\Illuminate\Session\TokenMismatchException::class);

        $middleware->handle($request, function ($request) {
            return response()->noContent();
        });
    }

    public function test_logout_and_password_update_and_reset_flow(): void
    {
        $user = User::create([
            'name' => 'Utilizador Conta',
            'email' => 'conta@unilicungo.ac.mz',
            'password' => Hash::make('SenhaAntiga123'),
            'role' => UserRole::DIRECCAO->value,
            'is_active' => true,
        ]);

        $this->actingAs($user)
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'SenhaAntiga123',
                'password' => 'NovaSenhaSegura123',
                'password_confirmation' => 'NovaSenhaSegura123',
            ])
            ->assertOk();

        $this->assertTrue(Hash::check('NovaSenhaSegura123', $user->fresh()->password));

        $token = Password::broker()->createToken($user);

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'OutraSenhaSegura123',
            'password_confirmation' => 'OutraSenhaSegura123',
        ])->assertOk();

        $this->assertTrue(Hash::check('OutraSenhaSegura123', $user->fresh()->password));

        // Sessões em base de dados podem ser listadas e revogadas
        \Illuminate\Support\Facades\DB::table('sessions')->insert([
            'id' => 'sessao-externa-1',
            'user_id' => $user->id,
            'ip_address' => '10.0.0.5',
            'user_agent' => 'TestBrowser',
            'payload' => base64_encode('a:0:{}'),
            'last_activity' => time(),
        ]);

        $this->actingAs($user)
            ->withHeaders([
                'Origin' => 'http://localhost:3000',
                'Referer' => 'http://localhost:3000',
            ])
            ->getJson('/api/v1/auth/sessions')
            ->assertOk()
            ->assertJsonFragment(['id' => 'sessao-externa-1']);

        $this->actingAs($user)
            ->withHeaders([
                'Origin' => 'http://localhost:3000',
                'Referer' => 'http://localhost:3000',
            ])
            ->deleteJson('/api/v1/auth/sessions/sessao-externa-1')
            ->assertOk();

        $this->assertDatabaseMissing('sessions', ['id' => 'sessao-externa-1']);

        $this->actingAs($user)
            ->postJson('/api/v1/auth/logout')
            ->assertStatus(204);

        $this->assertGreaterThan(0, AuditLog::where('action', 'auth.logout')->count());
    }
}
