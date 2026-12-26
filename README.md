# SmartQueue

![Java 21](https://img.shields.io/badge/Java-21-1455c0)
![Spring Boot 4.2](https://img.shields.io/badge/Spring_Boot-4.2-1455c0)
![React 19](https://img.shields.io/badge/React-19-1455c0)
![TypeScript](https://img.shields.io/badge/TypeScript-6-1455c0)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15%2B-1455c0)
![License: MIT](https://img.shields.io/badge/License-MIT-1455c0)

A live queue system for college offices and service desks. Visitors take a token on their phone or a kiosk, follow their place in line, and walk up when they're called. Staff run their counter from one screen, and admins see where the waiting builds up.

![Home page](docs/screenshots/home.png)

## Contents

- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Settings](#settings)
- [How it works](#how-it-works)
- [Project layout](#project-layout)
- [Documentation](#documentation)

## What it does

**Visitors**, in English, Hindi, Telugu or Tamil
- See live waiting times and the documents to bring before joining.
- Take a token in three guided steps, or describe what they need and get pointed to the right service.
- Follow the token live, on any phone through a QR code, with an alert when it's their turn.
- Print the token, leave the line, or rate the visit afterwards.

**Counter staff**
- Call, finish, miss, announce again or transfer a token, with keyboard shortcuts.
- Put someone who missed their turn back in line, at their original place.

**Hall display**
- Shows who goes where, sized for a TV, with a chime and spoken announcements in English, Hindi, Tamil and Telugu (depending on the voices installed on that computer).

**Admins**
- Visitors, waits, time at the counter and missed turns, compared with the period before.
- Plain-language warnings, such as when a line needs another counter.
- Services, counters, ratings, staff accounts and a CSV export.

## Screenshots

| Taking a token | My token |
| :-- | :-- |
| ![Your details](docs/screenshots/details.png) | ![Token page](docs/screenshots/token.png) |
| **Counter desk** | **Hall display** |
| ![Counter desk](docs/screenshots/desk.png) | ![Hall display](docs/screenshots/display.png) |

**Admin overview**

![Admin overview](docs/screenshots/admin.png)

## Quick start

You need **JDK 21+**, **Node.js 20.19+ or 22.12+** and **PostgreSQL 15+**.

1. Get the code and create the database.
   ```
   git clone https://github.com/Purnika5/SmartQueue.git
   ```
   ```sql
   CREATE DATABASE smart_queue;
   ```
2. Copy `backend/application-local.properties.example` to `backend/application-local.properties` and put your database password in it. Git ignores this file.
3. Start it in whichever way you like:
   - **Windows:** double-click `start.bat`.
   - **VS Code:** press `Ctrl+Shift+B` ("Run SmartQueue").
   - **Two terminals:**
     ```powershell
     # Terminal 1 (use ./mvnw on macOS or Linux)
     cd backend
     .\mvnw.cmd -Doutdir=target-run spring-boot:run

     # Terminal 2
     cd frontend
     npm install
     npm run dev
     ```
4. Open **http://localhost:5173**.

An empty database is filled with four services, four counters and the demo accounts below. An admin or staff account is only added when there isn't one yet.

| Role | Email | Password |
| :-- | :-- | :-- |
| Admin | admin@smartqueue.com | admin123 |
| Staff | staff@smartqueue.com | staff123 |

> [!WARNING]
> These passwords are public. Read [Before real use](docs/SECURITY.md#before-real-use) before other people can reach your server.

Something not working? See [Troubleshooting](docs/TROUBLESHOOTING.md).

## Settings

Put these in `backend/application-local.properties`, or set the environment variable.

| Property | Variable | Default | Purpose |
| :-- | :-- | :-- | :-- |
| `spring.datasource.url` | `DB_URL` | `jdbc:postgresql://localhost:5433/smart_queue` | Database address. A standard PostgreSQL install uses port 5432 |
| `spring.datasource.username` | `DB_USERNAME` | `postgres` | Database user |
| `spring.datasource.password` | `DB_PASSWORD` | none | Database password |
| `smartqueue.jwt.secret` | `JWT_SECRET` | random at each start | Signs sessions, 32+ characters. Without it, everyone signs in again after a restart |
| `smartqueue.jwt.hours` | | `12` | How long a session lasts |
| `gemini.api.key` | `GEMINI_API_KEY` | none | Optional. Lets the assistant use Google Gemini; without it, it answers from the service list |
| `gemini.model` | `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model name |
| `server.port` | `SERVER_PORT` | `8080` | Backend port. Also set `BACKEND_URL` for the website if you change it |

## How it works

```mermaid
graph LR
    V[Visitors] & S[Staff and admins] & H[Hall display] --> W[React website]
    W -->|JSON| B[Spring Boot backend]
    B -.->|live events| W
    B --> D[(PostgreSQL)]
    B -->|optional| G[Google Gemini]
```

- **No double calls.** Calling a ticket locks its row and skips rows that other counters have locked (`FOR UPDATE SKIP LOCKED`).
- **Fair priority.** Priority is a head start (20 minutes for senior or medical, 60 for urgent), not a separate lane, so nobody is pushed back forever.
- **Wait estimates that learn.** They blend the configured time with how long the last 20 visits really took, and count the open counters.
- **Live everywhere.** Every change is pushed to all open screens with Server-Sent Events.
- **Private by default.** Passwords are hashed, staff pages check the account's role, and tokens are followed with an unguessable code.

The reasoning behind each choice is in [Architecture](docs/ARCHITECTURE.md).

## Project layout

```
SmartQueue/
├── backend/                      Spring Boot application
│   ├── src/main/java/SmartQueueBackend/
│   │   ├── controller/           HTTP endpoints
│   │   ├── service/              Queue rules, wait estimates, analytics, assistant
│   │   ├── repository/           Database queries, including the locking ones
│   │   ├── entity/               Database tables
│   │   ├── dto/                  What the API accepts and returns
│   │   ├── security/             Sessions and access rules
│   │   ├── events/               Live updates
│   │   └── error/                Errors and their HTTP statuses
│   └── src/test/                 Unit and database tests
├── frontend/                     React website
│   └── src/
│       ├── pages/                One file per screen
│       ├── ui/                   Layouts, charts, assistant and shared pieces
│       └── lib/                  API client, live updates, translations, sound
├── docs/                         Documentation and screenshots
├── .vscode/tasks.json            "Run SmartQueue" for VS Code
└── start.bat                     Starts everything on Windows
```

## Documentation

| Guide | For |
| :-- | :-- |
| [User guide](docs/USER_GUIDE.md) | Visitors, counter staff and admins |
| [Architecture](docs/ARCHITECTURE.md) | How it is built, and why |
| [API reference](docs/API.md) | Every endpoint, with examples |
| [Database](docs/DATABASE.md) | Tables, statuses and upgrades |
| [Security](docs/SECURITY.md) | What is protected, and what to do before real use |
| [Deployment](docs/DEPLOYMENT.md) | Running it on a server |
| [Testing](docs/TESTING.md) | Running and adding tests |
| [Troubleshooting](docs/TROUBLESHOOTING.md) | Common problems and fixes |
| [Changelog](CHANGELOG.md) | What changed in each version |
| [Contributing](CONTRIBUTING.md) | Branches, code style and pull requests |

## Ideas for later

- SMS or WhatsApp message when a visitor is two places away
- Docker setup and a GitHub Actions build
- Appointments booked ahead of time

## License

[MIT](LICENSE)
