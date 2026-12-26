# Deployment

A setup for one server: the backend runs as a service, and a web server delivers the website and passes `/api` on to it. Go through [Before real use](SECURITY.md#before-real-use) first.

```mermaid
graph LR
    B[Browser] -->|HTTPS| N[nginx]
    N -->|website files| F[frontend/dist]
    N -->|/api| S[Spring Boot :8080] --> D[(PostgreSQL)]
```

## 1. Build

```
cd backend
./mvnw -DskipTests package        # target/backend-0.0.1-SNAPSHOT.jar

cd ../frontend
npm ci
npm run build                     # dist/
```

The demo account buttons on the sign-in page are left out of this build.

## 2. Run the backend

An example for systemd, in `/etc/systemd/system/smartqueue.service`:

```ini
[Unit]
Description=SmartQueue backend
After=network.target postgresql.service

[Service]
User=smartqueue
WorkingDirectory=/opt/smartqueue
EnvironmentFile=/etc/smartqueue.env
ExecStart=/usr/bin/java -jar backend.jar
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

`/etc/smartqueue.env`, readable only by root:

```
DB_URL=jdbc:postgresql://localhost:5432/smart_queue
DB_USERNAME=smartqueue
DB_PASSWORD=...
JWT_SECRET=...
SERVER_ADDRESS=127.0.0.1
```

Create a secret with `openssl rand -base64 48`.

## 3. Put a web server in front

```nginx
limit_req_zone $binary_remote_addr zone=signin:10m rate=10r/m;
limit_req_zone $binary_remote_addr zone=join:10m   rate=30r/m;

server {
    listen 443 ssl;
    server_name queue.example.com;
    # ssl_certificate and ssl_certificate_key go here

    root /opt/smartqueue/dist;

    location / {
        try_files $uri /index.html;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:8080;
    }

    location = /api/auth/login {
        limit_req zone=signin burst=5;
        proxy_pass http://127.0.0.1:8080;
    }

    location = /api/queue/join {
        limit_req zone=join burst=20;
        proxy_pass http://127.0.0.1:8080;
    }

    # Live updates: a connection that stays open and must not be buffered
    location = /api/events {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_read_timeout 1h;
    }
}
```

Visitors on the same campus network may share one address. If the kiosk gets "too many requests", raise the `join` limit.

## 4. Check it

- `https://queue.example.com/api/services` returns the services.
- The website shows no "Reconnecting" message.
- Take a token on a phone and call it from the counter desk. The phone should change within a second or two. If it takes about 20 seconds, live events are being buffered.

## Backups

```
pg_dump -Fc smart_queue > smart_queue-$(date +%F).dump
pg_restore --clean --if-exists -d smart_queue smart_queue-2026-12-26.dump
```

## Updating

Back up, build, replace `backend.jar` and `dist`, and restart the service. Database columns are added at startup. Tickets and accounts are kept.
