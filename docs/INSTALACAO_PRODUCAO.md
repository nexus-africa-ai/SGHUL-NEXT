# Guia de Instalação em Produção — SGHUL Next Generation

Este guia descreve os procedimentos oficiais para instalar, configurar e colocar em operação o **SGHUL Next Generation** (Universidade Licungo) num servidor real, mantendo a arquitectura **React 19 + TypeScript + Vite (`frontend/`)** e **Laravel 13 + PHP 8.3+ + Sanctum + MySQL (`backend/`)**.

> **Nota Crítica:** O código original legado em `/sghul/` e a base de dados original (`sghul`) **não devem ser apagados nem sobrescritos**. Nunca execute `php artisan migrate:fresh` em produção ou sobre bases com dados reais.

---

## 1. Pré-requisitos de Infra-estrutura

### Backend (`/backend`)
- **Sistema Operativo:** Ubuntu 22.04 / 24.04 LTS ou Debian 12
- **PHP:** `>= 8.3` (CLI e FPM `php8.3-fpm`)
- **Extensões PHP obrigatórias:** `pdo_mysql`, `mbstring`, `openssl`, `xml`, `zip`, `gd`, `dom`, `ctype`, `fileinfo`, `bcmath`
- **Composer:** `>= 2.7`
- **Base de Dados:** MySQL `8.0+` ou MariaDB `10.6+` (UTF-8 `utf8mb4_unicode_ci`)
- **Gestor de Processos:** `supervisor` (para `queue:work`)
- **Servidor Web / Proxy TLS:** Nginx (ou Apache com SSL/TLS Let's Encrypt / certificado institucional)

### Frontend (`/frontend`)
- **Node.js:** `>= 20.x` LTS (apenas em tempo de compilação CI/servidor de build)
- **npm:** `>= 10.x`

---

## 2. Preparação do Backend Laravel 13

> **Estrutura Executável Completa (Windows/XAMPP e Linux):** A pasta `/backend/` já inclui toda a estrutura oficial Laravel 13 pronta para execução directa (`artisan`, `public/index.php`, `public/.htaccess`, `routes/web.php`, `routes/api.php`, `routes/console.php`, `bootstrap/app.php`, `bootstrap/providers.php`, `bootstrap/cache/`, `storage/*`, `phpunit.xml`, `composer.json` e `.env.example`). Basta executar `composer install` na pasta `backend/`.
>
> *(Em Windows/XAMPP, aponte o `DocumentRoot` do VirtualHost Apache para `.../backend/public` e confirme que `mod_rewrite` está activo no `httpd.conf` para que `public/.htaccess` funcione correctamente.)*

### 2.1. Criação da Base de Dados e Utilizadores MySQL

Crie uma base de dados **nova e separada** (`sghul_ng`) e nunca partilhe credenciais administrativas sem necessidade:

```sql
CREATE DATABASE sghul_ng CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Utilizador da aplicação SGHUL Next Generation
CREATE USER 'sghul_user'@'localhost' IDENTIFIED BY 'DEFINIR_SENHA_FORTE_AQUI';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP
  ON sghul_ng.* TO 'sghul_user'@'localhost';

-- Utilizador apenas-leitura exclusivo para migrar da base legada (sghul)
CREATE USER 'sghul_legacy_ro'@'localhost' IDENTIFIED BY 'DEFINIR_SENHA_RO_AQUI';
GRANT SELECT ON sghul.* TO 'sghul_legacy_ro'@'localhost';

FLUSH PRIVILEGES;
```

### 2.2. Instalação de Dependências e Configuração Inicial

```bash
cd /var/www/sghul-ng/backend
composer install --no-dev --optimize-autoloader
cp .env.example .env
php artisan key:generate
```

Edite `backend/.env` para o ambiente de produção HTTPS (substituindo pelos domínios reais):

```dotenv
APP_NAME="SGHUL Next Generation"
APP_ENV=production
APP_DEBUG=false
APP_TIMEZONE=Africa/Maputo
APP_URL=https://api.horarios.unilicungo.ac.mz
FRONTEND_URL=https://horarios.unilicungo.ac.mz

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=sghul_ng
DB_USERNAME=sghul_user
DB_PASSWORD=COLOQUE_A_SUA_PASSWORD

SESSION_DRIVER=database
SESSION_LIFETIME=240
SESSION_ENCRYPT=true
SESSION_HTTP_ONLY=true
SESSION_SAME_SITE=lax
SESSION_SECURE_COOKIE=true
SESSION_DOMAIN=.unilicungo.ac.mz

SANCTUM_STATEFUL_DOMAINS=horarios.unilicungo.ac.mz
CORS_ALLOWED_ORIGINS=https://horarios.unilicungo.ac.mz
TRUSTED_PROXIES=127.0.0.1

QUEUE_CONNECTION=database
DB_QUEUE_TABLE=jobs
DB_QUEUE_RETRY_AFTER=180

CACHE_STORE=file
FILESYSTEM_DISK=local

MAIL_MAILER=smtp
MAIL_HOST=smtp.unilicungo.ac.mz
MAIL_PORT=587
MAIL_USERNAME=nao-responder@unilicungo.ac.mz
MAIL_PASSWORD=COLOQUE_A_SUA_PASSWORD
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS=nao-responder@unilicungo.ac.mz
MAIL_FROM_NAME="SGHUL Next Generation"
```

### 2.3. Execução Segura das 22 Migrations e Optimização

```bash
php artisan migrate --force
php artisan db:seed --force
php artisan storage:link
php artisan optimize
```

> **`DatabaseSeeder` é seguro para produção:** garante apenas a existência do registo inicial em `institution_settings` e não cria contas fictícias ou senhas padrão.
> **Proibição absoluta:** nunca execute `php artisan migrate:fresh` sobre a base de dados original nem em produção.

### 2.4. Worker de Filas Assíncronas (`GenerateScheduleJob`)

Inicie o worker sob gestão do Supervisor (ver detalhe em `docs/CONFIGURACAO_SERVIDOR.md`):

```bash
php artisan queue:work database --sleep=3 --tries=1 --timeout=120
```

---

## 3. Preparação do Frontend React 19 + Vite

1. Configure o ficheiro de ambiente de produção a partir do modelo `frontend/.env.production.example`:
   ```bash
   cd /var/www/sghul-ng/frontend
   cp .env.production.example .env.production
   ```
2. Confirme em `frontend/.env.production` que **não existem URLs `localhost` nem `127.0.0.1`**:
   ```dotenv
   VITE_API_BASE_URL=https://api.horarios.unilicungo.ac.mz
   VITE_API_PREFIX=/api/v1
   VITE_APP_NAME="SGHUL Next Generation"
   ```
   *(Se o frontend e o backend partilharem exactamente o mesmo domínio atrás de Nginx com `/api` e `/sanctum` redireccionados para o Laravel, `VITE_API_BASE_URL` pode ficar vazio para pedidos relativos.)*
3. Instale dependências e compile o bundle estático de produção:
   ```bash
   npm ci
   npm run lint
   npm run build
   ```
4. Publique o conteúdo de `frontend/dist/` na raiz servida pelo Nginx (`root /var/www/sghul-ng/frontend/dist;`).

---

## 4. Verificação Pós-Instalação

1. **Estado da API e Base de Dados:**
   ```bash
   curl -fsS https://api.horarios.unilicungo.ac.mz/api/v1/health
   ```
   Esperado: HTTP `200` com `{"status":"ok","service":"SGHUL Next Generation API","version":"v1","database":"connected"}`.
2. **Cookie CSRF Sanctum:** aceda ao portal público (`https://horarios.unilicungo.ac.mz/`) e teste o login na consola do navegador verificando ausência de erros de CORS ou cookie bloqueado.
3. **Exportações e Filas:** valide uma exportação PDF (`barryvdh/laravel-dompdf`), uma exportação Excel (`phpoffice/phpspreadsheet`) e uma execução de geração assíncrona confirmando que `sghul-queue-worker` processa o job.

---

## 5. Resolução de Problemas Comuns

| Sintoma | Causa Provável | Resolução |
|---|---|---|
| HTTP `419` / `CSRF token mismatch` no login | `SANCTUM_STATEFUL_DOMAINS` ou `SESSION_DOMAIN` incompatível com o domínio HTTPS do browser. | Alinhar `SESSION_DOMAIN=.unilicungo.ac.mz`, `SANCTUM_STATEFUL_DOMAINS` (sem `https://`), `SESSION_SECURE_COOKIE=true` e `TRUSTED_PROXIES`. |
| Erro de CORS no browser | `CORS_ALLOWED_ORIGINS` sem o esquema `https://` exacto do frontend. | Confirmar origem exacta em `CORS_ALLOWED_ORIGINS` e executar `php artisan config:clear && php artisan optimize`. |
| Geração automática fica sempre `Em fila` | Worker `queue:work` parado. | Verificar `supervisorctl status sghul-queue-worker` e reiniciar se necessário. |
| PDF com caracteres inválidos ou erro de memória | Extensão `gd`/`dom` em falta ou `memory_limit` baixo no PHP. | Instalar `php8.3-gd php8.3-xml` e definir `memory_limit = 256M` no `php.ini`. |
| Erro no `composer install` | Extensão `zip` ou versão PHP `< 8.3`. | Confirmar `php -v` (`>= 8.3`) e extensões requeridas. |
