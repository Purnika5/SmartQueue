# Troubleshooting

The backend's messages are in its terminal. To keep them in a file as well, add `logging.file.name=target/smartqueue.log` to `backend/application-local.properties`.

## "The SmartQueue server isn't responding"

The website works, but the backend doesn't. Look at the backend's terminal; the usual causes are below. The website recovers by itself once the backend is up.

## `Connection to localhost:5433 refused`

PostgreSQL isn't running, or it uses another port.

1. In PowerShell as administrator:
   ```powershell
   Get-Service postgresql*
   Get-Service postgresql* | Start-Service
   ```
2. If it's running, check the port:
   ```powershell
   Select-String 'C:\Program Files\PostgreSQL\*\data\postgresql.conf' -Pattern '^\s*port'
   ```
   Put that number in `spring.datasource.url`.

If no service is listed although PostgreSQL is installed, program files may be missing. Back up the `data` folder, then run the installer for the **same major version** again.

## `password authentication failed for user "postgres"`

The password in `backend/application-local.properties` is wrong. If that file doesn't exist, copy it from `application-local.properties.example`.

## `database "smart_queue" does not exist`

Create it: `CREATE DATABASE smart_queue;`

## `Port 8080 was already in use`

Another copy of the backend, or another program, uses the port.

```powershell
Get-Process -Id (Get-NetTCPConnection -LocalPort 8080 -State Listen).OwningProcess
```

Stop it, or set `server.port` to another number and start the website with that address:

```powershell
$env:BACKEND_URL = 'http://localhost:8081'; npm run dev
```

## VS Code shows many Java errors, or `Unresolved compilation problem`

The Java extension hasn't noticed new files. Press `Ctrl+Shift+P` and run **Java: Clean Java Language Server Workspace**.

Start the backend with the **Run SmartQueue** task, not with the ▷ button above a file: that compiles one file on its own and always fails. The task also uses its own folder, `target-run`, so the extension can't disturb a running backend.

## `The token '&&' is not a valid statement separator`

Windows PowerShell 5 doesn't know `&&`. Run the commands one after the other.

## No sound on the hall display

Click **Turn on announcements** each time the page is opened. If a language isn't offered, install its voice in Windows under **Time & language → Speech**, then restart the browser.

## Phones can't open the site or the QR code

`localhost` only works on the same computer. Run `npm run dev -- --host`, open the **Network** address it prints on the computer too, and take the token there, because the QR code contains the address of the page. Both devices need the same Wi-Fi, and Windows may ask to allow the connection.

## Everyone is signed out after a restart

Set `smartqueue.jwt.secret`.
