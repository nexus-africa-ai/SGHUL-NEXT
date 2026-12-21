# Configuração do Servidor de Produção — SGHUL Next Generation

Este documento fornece as configurações de referência para **Nginx**, **PHP-FPM 8.3+**, **Supervisor (Queue Worker)**, **MySQL 8 / MariaDB** e rotação de logs em produção para a Universidade Licungo.

---

## 1. PHP 8.3+ e PHP-FPM (`/etc/php/8.3/fpm/conf.d/99-sghul.ini`)

```ini
memory_limit = 256M
max_execution_time = 120
upload_max_filesize = 16M
post_max_size = 20M
date.timezone = Africa/Maputo
expose_php = Off
opcache.enable = 1
opcache.validate_timestamps = 0
opcache.max_accelerated_files = 20000
opcache.memory_consumption = 192
```

*(Após actualizações de código em produção, execute `sudo systemctl reload php8.3-fpm` para renovar a cache OPcache.)*

---

## 2. Nginx — Frontend SPA + Backend API Laravel (HTTPS)

### Opção Recomendada: Subdomínios no mesmo domínio pai (`horarios.unilicungo.ac.mz` e `api.horarios.unilicungo.ac.mz`)

#### Virtual Host Frontend (`/etc/nginx/sites-available/sghul-frontend.conf`)

```nginx
server {
    listen 80;
    server_name horarios.unilicungo.ac.mz;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name horarios.unilicungo.ac.mz;

    ssl_certificate     /etc/letsencrypt/live/horarios.unilicungo.ac.mz/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/horarios.unilicungo.ac.mz/privkey.pem;

    root /var/www/sghul-ng/frontend/dist;
    index index.html;

    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

#### Virtual Host Backend Laravel (`/etc/nginx/sites-available/sghul-api.conf`)

```nginx
server {
    listen 80;
    server_name api.horarios.unilicungo.ac.mz;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name api.horarios.unilicungo.ac.mz;

    ssl_certificate     /etc/letsencrypt/live/api.horarios.unilicungo.ac.mz/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.horarios.unilicungo.ac.mz/privkey.pem;

    root /var/www/sghul-ng/backend/public;
    index index.php;

    client_max_body_size 16M;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ~ \.php$ {
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
        fastcgi_param HTTP_X_FORWARDED_PROTO $scheme;
        fastcgi_param HTTP_X_FORWARDED_FOR $proxy_add_x_forwarded_for;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        fastcgi_read_timeout 120s;
    }

    location ~ /\.(?!well-known).* {
        deny all;
    }
}
```

---

## 3. Supervisor — Worker da Fila de Geração (`/etc/supervisor/conf.d/sghul-queue.conf`)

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
stdout_logfile=/var/log/supervisor/sghul-queue-worker.log
stopwaitsecs=130
```

Activar:
```bash
sudo supervisorctl reread
sudo supervisorctl update
sudo supervisorctl start sghul-queue-worker:*
```

---

## 4. Agendador Laravel (`cron`) e Permissões de Pastas

Adicione ao crontab do utilizador `www-data`:
```cron
* * * * * cd /var/www/sghul-ng/backend && php artisan schedule:run >> /dev/null 2>&1
```

Permissões mínimas em `/var/www/sghul-ng/backend`:
```bash
sudo chown -R www-data:www-data /var/www/sghul-ng/backend/storage /var/www/sghul-ng/backend/bootstrap/cache
sudo chmod -R 775 /var/www/sghul-ng/backend/storage /var/www/sghul-ng/backend/bootstrap/cache
sudo chmod 640 /var/www/sghul-ng/backend/.env
```

---

## 5. Segurança de Cookies, CSRF e CORS em Produção

- **Cookies HttpOnly + Secure + SameSite:** geridos via `backend/config/session.php` (`SESSION_SECURE_COOKIE=true`, `SESSION_HTTP_ONLY=true`, `SESSION_ENCRYPT=true`).
- **Protecção CSRF:** middleware Laravel 13 `PreventRequestForgery` (`backend/config/sanctum.php`), alimentado por `GET /sanctum/csrf-cookie` no cliente `frontend/src/lib/http.ts`.
- **Proxy Reverso Confiável:** `TRUSTED_PROXIES=127.0.0.1` em `backend/.env` activa `trustProxies` em `backend/bootstrap/app.php` garantindo que `$request->ip()` e `$request->isSecure()` reflectem o cliente real atrás do Nginx.
- **Limpeza automática recomendada de logs:** manter rotação `logrotate` em `/var/www/sghul-ng/backend/storage/logs/*.log` (30 dias, compressão `gzip`).
