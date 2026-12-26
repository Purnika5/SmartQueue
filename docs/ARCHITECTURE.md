# Architecture

- [Overview](#overview)
- [Backend](#backend)
- [A ticket's life](#a-tickets-life)
- [Order of the line](#order-of-the-line)
- [Several counters at once](#several-counters-at-once)
- [Estimated wait](#estimated-wait)
- [Live updates](#live-updates)
- [Assistant](#assistant)
- [Website](#website)
- [Decisions](#decisions)
- [Limits](#limits)

## Overview

```mermaid
graph TB
    subgraph Website["Website (React, port 5173 in development)"]
        Visitor[Visitor pages]
        Desk[Counter desk]
        Admin[Admin pages]
        Display[Hall display]
    end
    subgraph Backend["Backend (Spring Boot, port 8080)"]
        Filter[Session filter and access rules]
        Controllers --> Services --> Repositories
        Services --> Live[Live updates]
    end
    Website -->|/api, JSON| Filter --> Controllers
    Live -.->|Server-Sent Events| Website
    Repositories --> DB[(PostgreSQL)]
    Services -->|optional| Gemini[Google Gemini]
```

The website only uses `/api` on its own address. In development Vite passes those requests on to the backend; on a server a web server does (see [Deployment](DEPLOYMENT.md)).

## Backend

`backend/src/main/java/SmartQueueBackend`

| Package | Contents |
| :-- | :-- |
| `controller` | HTTP endpoints. No logic |
| `service` | `QueueTicketService` (a ticket's life), `WaitEstimator`, `AnalyticsService`, `AiService`, and management of services, counters and users |
| `repository` | Queries, including the locking ones |
| `entity` | Database tables. Tickets and users are never returned directly, because they hold personal details |
| `dto` | `Requests` (validated input) and `Views` (output) |
| `security` | `TokenService` (sessions), `TokenFilter`, and the access rules in `SecurityConfig` |
| `events` | `QueueEvent`, and `LiveUpdates` which sends it to browsers |
| `error` | `ApiException` and its translation to HTTP statuses |

Two classes sit at the top: `DataInitializer` fills an empty database and upgrades data from earlier versions, and `DailyReset` closes tickets left over from earlier days, at startup and just after midnight.

## A ticket's life

```mermaid
stateDiagram-v2
    [*] --> WAITING: join
    WAITING --> CALLED: call next
    WAITING --> CANCELLED: visitor leaves
    CALLED --> COMPLETED: done
    CALLED --> SKIPPED: missed
    CALLED --> WAITING: transfer to another service
    SKIPPED --> WAITING: back in line
    WAITING --> EXPIRED: next day
    CALLED --> EXPIRED: next day
```

Every change locks the ticket and checks its status first. If two people act on the same ticket, the second gets a clear 409 answer.

```mermaid
sequenceDiagram
    actor Visitor
    actor Staff
    participant API as Backend
    participant DB as PostgreSQL
    participant Screens as Open screens
    Visitor->>API: POST /queue/join
    API->>DB: lock services, choose number, save ticket
    API-->>Visitor: token and tracking code
    API-)Screens: JOINED
    Staff->>API: POST /staff/next
    API->>DB: lock the next free ticket
    API-->>Staff: ticket
    API-)Screens: CALLED
    Note over Visitor,Screens: The visitor is alerted and the hall display announces the token
    Staff->>API: POST /staff/complete
    API-)Screens: COMPLETED
    Visitor->>API: POST feedback
```

## Order of the line

Each ticket has an `effectiveAt` time: when the visitor joined, minus a head start for priority.

| Priority | Head start |
| :-- | :-- |
| `NORMAL` | none |
| `HIGH` (senior or medical) | 20 minutes |
| `URGENT` | 60 minutes |

The lowest `effectiveAt` is called first, and the same order gives the "people ahead of you" number, so the two always agree.

With separate priority lanes, a steady flow of urgent visitors could block everyone else. With a head start, a standard visitor who has waited 61 minutes goes before an urgent one who just arrived.

A transferred or missed ticket keeps its `effectiveAt`, so nobody loses the time they already waited.

## Several counters at once

| Situation | Protection |
| :-- | :-- |
| Two counters call at the same moment | The ticket is read with `FOR UPDATE SKIP LOCKED`, so each gets a different person without waiting for the other |
| Two visitors join at the same moment | The service rows are locked while the number is chosen, so numbers aren't repeated |
| One counter calls twice | The counter row is locked, and a counter with an open ticket can't call another |

Tests cover the first two with 8 counters and 20 visitors at once.

## Estimated wait

```
handling = (configured minutes × 5 + the last 20 real durations) ÷ (5 + number of durations)
wait     = (people ahead × handling + busy counters × handling ÷ 2) ÷ open counters
```

The configured time counts as five visits, so a new service starts with a sensible estimate and then follows reality. Busy counters add half a visit, because on average the person there is halfway through. Visits over 60 minutes are ignored: they are usually forgotten tickets.

## Live updates

```mermaid
graph LR
    A[Service changes data] --> B[Transaction commits] --> C[LiveUpdates] --> D[Every open browser] --> E[Each screen reloads its own data]
```

- Events are sent **after** the commit, so a screen never reloads too early.
- Events say *what* changed and never contain names. Each screen then asks for the data it is allowed to see.
- `useLive(load)` in `frontend/src/lib/live.ts` loads data and loads it again on every event. All parts of a page share one connection.
- If the connection drops, the browser reconnects and catches up. Screens also reload every 20 seconds as a fallback.

## Assistant

With a Gemini key, the question is sent with the current services, documents and waiting times. Without a key, or if Gemini can't be reached, the backend answers from the service list. The service to suggest is always chosen by the backend's own word matching, not by Gemini.

A visitor can also enter their own key. It is kept in their browser and sent with their questions, and the backend doesn't store it.

## Website

`frontend/src`

| Folder | Contents |
| :-- | :-- |
| `pages` | One file per screen |
| `ui` | `VisitorLayout`, `Workspace` (staff and admins), charts, assistant and shared pieces |
| `lib` | API client, live updates, translations, sound and formatting |

- **Addresses** are kept after `#`, such as `#/track/CODE`, so no server setup is needed for them.
- **Translations** are in `lib/words.ts`. TypeScript reports an error if a language is missing a word. To add a language, copy one of the lists and add it to `languages`.
- **Colours** are variables at the top of `index.css`, with a second set for the dark theme.

## Decisions

| Choice | Instead of | Why |
| :-- | :-- | :-- |
| Server-Sent Events | WebSockets | Updates only go one way. Plain HTTP, and the browser reconnects by itself |
| Database locks | A separate queue such as Redis | PostgreSQL already handles this safely, with one less thing to run |
| Head start for priority | Separate lanes | Nobody waits forever |
| Tracking codes | Accounts for visitors | Walk-in visitors shouldn't have to register |
| Role read from the database on every request | Role stored in the session | Removing someone's access works at once |

## Limits

- Open screens are remembered by one backend. Running several copies would need a shared channel, such as PostgreSQL `LISTEN/NOTIFY`.
- The database structure is updated by Hibernate (`ddl-auto=update`), which adds columns but never removes or renames them. A tool such as Flyway is a better fit once several installations exist.
- Times are stored without a time zone. The backend, and the people using it, are expected to be in the same one.
