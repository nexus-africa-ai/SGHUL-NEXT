# Guia de Instalação e Integração — SGHUL Next Generation

Este documento descreve a configuração independente do **Frontend (React 19 + TypeScript)** e do **Backend (Laravel 13 + MySQL 8 / MariaDB)**, bem como a sua ligação segura via **Laravel Sanctum**.

> **Nota de Ambiente:** O runtime do Google AI Studio executa apenas o Frontend (Vite/Node.js). O Backend Laravel 13 + MySQL/MariaDB deve ser executado num servidor PHP 8.3+ externo (local ou servidor universitário).

---

## 1. Requisitos

### Frontend (`/frontend`)
- Node.js `>= 20.x`
- npm `>= 10.x`

### Backend (`/backend`)
- **PHP `>= 8.3`** (Laravel 13 exige PHP 8.3 ou superior) com extensões `pdo_mysql`, `mbstring`, `openssl`, `xml`, `zip`, `gd`
- **Laravel `^13.0`** + **Laravel Sanctum `^4.1`**
- **Composer `>= 2.7`**
- **MySQL `8.0+`** ou **MariaDB `10.6+`**

---

## 2. Configuração do Backend Laravel 13 (`/backend`)

1. Aceda à pasta `backend/` e instale as dependências PHP:
   ```bash
   composer install
   ```
   *(Se estiver a iniciar sobre um skeleton `laravel/laravel:^13.0`, integre as pastas `app/`, `bootstrap/`, `config/`, `database/` e `routes/` deste repositório na raiz do projecto Laravel 13.)*

2. Copie o ficheiro de ambiente e gere a chave da aplicação:
   ```bash
   cp .env.example .env
   php artisan key:generate
   ```

3. Crie a base de dados `sghul_ng` em MySQL 8 / MariaDB:
   ```sql
   CREATE DATABASE sghul_ng CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

4. Configure em `backend/.env` os domínios permitidos para cookies Sanctum e CORS:
   ```dotenv
   APP_URL=http://localhost:8000
   FRONTEND_URL=http://localhost:3000

   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=sghul_ng
   DB_USERNAME=sghul_user
   DB_PASSWORD=COLOQUE_A_SUA_PASSWORD

   SESSION_DRIVER=database
   SESSION_HTTP_ONLY=true
   SESSION_SAME_SITE=lax
   SESSION_SECURE_COOKIE=false
   SANCTUM_STATEFUL_DOMAINS=localhost:3000,127.0.0.1:3000
   CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
   ```
   > **Em produção (HTTPS):** defina `SESSION_SECURE_COOKIE=true`, `SESSION_SAME_SITE=none` (se frontend e backend estiverem em subdomínios distintos) ou `lax` (no mesmo domínio pai com `SESSION_DOMAIN=.unilicungo.ac.mz`).

5. Execute as migrations e verifique a instalação Laravel 13:
   ```bash
   php artisan about
   php artisan migrate
   php artisan route:list --path=api/v1
   ```

6. Inicie o servidor Laravel:
   ```bash
   php artisan serve --host=127.0.0.1 --port=8000
   ```

---

## 3. Configuração do Frontend (`/frontend`)

1. Copie `.env.example` para `.env`:
   ```bash
   cp frontend/.env.example frontend/.env
   ```

2. Confirme o endereço do backend Laravel:
   ```dotenv
   VITE_API_BASE_URL=http://localhost:8000
   VITE_API_PREFIX=/api/v1
   VITE_APP_NAME="SGHUL Next Generation"
   ```

3. Para correr o frontend standalone localmente:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

---

## 4. Fluxo de Autenticação Segura (Laravel 13 + Sanctum, Sem `localStorage`)

1. Antes do primeiro pedido `POST`/`PUT`/`PATCH`/`DELETE`, o cliente HTTP (`frontend/src/lib/http.ts`) solicita `GET /sanctum/csrf-cookie` com `credentials: 'include'`.
2. No Laravel 13, o middleware `PreventRequestForgery` (configurado em `config/sanctum.php` na chave `prevent_request_forgery`) valida a origem e o token CSRF.
3. O cliente lê `XSRF-TOKEN` e envia-o no cabeçalho `X-XSRF-TOKEN`.
4. O utilizador autenticado fica apenas na memória da aplicação React (TanStack Query), sem armazenar tokens em `localStorage` ou `sessionStorage`.

---

## 5. Fila Assíncrona para o Motor de Geração (`queue:work`)

A geração automática de horários executa via `GenerateScheduleJob` com suporte a fila em base de dados (`QUEUE_CONNECTION=database`, configurada em `backend/config/queue.php` e tabela `jobs` criada pela migration `000021`).

1. Confirme em `backend/.env`:
   ```dotenv
   QUEUE_CONNECTION=database
   DB_QUEUE_TABLE=jobs
   DB_QUEUE=default
   DB_QUEUE_RETRY_AFTER=180
   ```

2. Em desenvolvimento local, inicie o worker em paralelo com `php artisan serve`:
   ```bash
   php artisan queue:work --tries=1 --timeout=120
   ```

3. Em produção (Linux com Supervisor), mantenha um processo dedicado:
   ```ini
   [program:sghul-queue-worker]
   process_name=%(program_name)s_%(process_num)02d
   command=php /var/www/sghul-ng/backend/artisan queue:work database --sleep=3 --tries=1 --timeout=120
   autostart=true
   autorestart=true
   stopasgroup=true
   killasgroup=true
   user=www-data
   numprocs=1
   redirect_stderr=true
   stdout_logfile=/var/log/supervisor/sghul-queue.log
   ```
   > Caso um job exceda o tempo limite ou lance excepção não tratada, o método `GenerateScheduleJob::failed()` marca automaticamente o registo em `schedule_generation_runs` com `status = 'failed'`, evitando execuções presas no painel do utilizador.

---

## 6. Checklist de Produção HTTPS (Sanctum + CORS + Proxy)

- Defina `APP_ENV=production` e `APP_DEBUG=false` em `backend/.env`.
- Garanta `SESSION_SECURE_COOKIE=true`, `SESSION_HTTP_ONLY=true` e `SESSION_SAME_SITE=lax` (ou `none` entre subdomínios distintos sob HTTPS).
- Inclua o domínio real do frontend em `SANCTUM_STATEFUL_DOMAINS` e `CORS_ALLOWED_ORIGINS` (sem wildcards `*`).
- Configure o cabeçalho `X-Forwarded-Proto` no Nginx/Apache caso exista terminação SSL no proxy inverso (`trustProxies`).

---

## 7. Verificação e Testes Automatizados (Fase 8)

### Frontend (executável em Node.js 20+)
```bash
npx tsx --test --tsconfig tsconfig.json frontend/tests/*.ts frontend/tests/*.tsx
cd frontend && npm run lint && npm run build
```

### Backend (executável em ambiente externo com PHP 8.3+, Composer e MySQL/MariaDB)
```bash
cd backend
php artisan migrate --fresh --seed
php artisan test
```
Os testes de integração e segurança encontram-se em `backend/tests/Feature/` (`AuthSecurityTest.php`, `RbacIsolationTest.php`, `ScheduleEngineTest.php`, `PublicationAndReportsTest.php`, `Phase8IntegrationAndSecurityTest.php`, entre outros).
