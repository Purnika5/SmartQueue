# API reference

Base address: `http://localhost:8080/api`. Bodies are JSON. Times are local to the server, without a time zone.

- [Signing in](#signing-in)
- [Errors](#errors)
- [Everyone](#everyone)
- [Signed in](#signed-in)
- [Staff and admins](#staff-and-admins)
- [Admins](#admins)
- [Live events](#live-events)

## Signing in

```
POST /auth/login
{"email": "staff@smartqueue.com", "password": "staff123"}
```
```json
{
  "user": {"id": 2, "name": "Counter Officer Sarah", "email": "staff@smartqueue.com", "role": "STAFF"},
  "token": "eyJhbGciOi..."
}
```

Send the token with later requests as `Authorization: Bearer <token>`. It lasts 12 hours.

## Errors

```json
{"message": "Nobody is waiting for ID Card Issuance."}
```

| Status | Meaning |
| :-- | :-- |
| 400 | Something in the request is missing or invalid |
| 401 | Not signed in, or the session has expired |
| 403 | Signed in, but the account's role isn't allowed |
| 404 | It doesn't exist |
| 409 | Not possible right now, such as calling someone when nobody is waiting |

## Everyone

| Method | Path | Purpose |
| :-- | :-- | :-- |
| POST | `/auth/login` | `{email, password}` → `{user, token}` |
| POST | `/auth/register` | `{name, email, password}` → `{user, token}`. Always a customer account. Password: 8 to 72 characters |
| GET | `/services` | Services with live wait, people waiting and open counters |
| GET | `/counters` | Counters and their status |
| POST | `/queue/join` | Take a token |
| GET | `/queue/track/{code}` | Ticket, people ahead and estimated wait |
| POST | `/queue/track/{code}/cancel` | Leave the line |
| POST | `/queue/track/{code}/feedback` | `{rating: 1-5, comment?}`, once the visit is complete |
| GET | `/queue/board` | Data for the hall display. No names |
| POST | `/ai/chat` | `{message, apiKey?}` → answer and a suggested service |
| GET | `/events` | [Live events](#live-events) |

### Take a token

```
POST /queue/join
{"serviceId": 1, "userName": "Meera Iyer", "userEmail": "meera@example.com", "priority": "HIGH"}
```

Only `serviceId` is required. `priority` is `NORMAL` (default), `HIGH` or `URGENT`. The answer is the same as for `GET /queue/track/{code}`:

```json
{
  "trackingCode": "Z7QMGRUWZ3",
  "ticket": {
    "id": 3288,
    "tokenNumber": "B012",
    "customerName": "Meera Iyer",
    "serviceId": 1,
    "serviceName": "Bonafide Certificate",
    "counterId": null,
    "counterName": null,
    "status": "WAITING",
    "priority": "HIGH",
    "createdAt": "2026-12-26T14:39:33.952949179",
    "calledAt": null,
    "completedAt": null,
    "rating": null
  },
  "positionAhead": 0,
  "estimatedWaitMinutes": 1,
  "openCounters": 1,
  "requiredDocuments": "Student ID card\nFee receipt for the current term"
}
```

409 if the service is closed, or if this email already has an open token for it.

### Services

```json
[
  {
    "id": 1,
    "name": "Bonafide Certificate",
    "description": "Request bonafide certificate, study verification, or conduct letters.",
    "averageServiceTime": 5,
    "requiredDocuments": "Student ID card\nFee receipt for the current term",
    "active": true,
    "waiting": 1,
    "openCounters": 1,
    "estimatedWaitMinutes": 5
  }
]
```

## Signed in

| Method | Path | Purpose |
| :-- | :-- | :-- |
| GET | `/auth/me` | The current account |
| GET | `/queue/mine` | The account's last 20 tokens |

## Staff and admins

| Method | Path | Purpose |
| :-- | :-- | :-- |
| GET | `/staff/desk/{counterId}` | Current ticket, line, missed tokens and today's figures |
| POST | `/staff/next?counterId=` | Call the next person |
| POST | `/staff/complete/{ticketId}` | Finish the visit |
| POST | `/staff/skip/{ticketId}` | The person didn't come |
| POST | `/staff/recall/{ticketId}` | Announce again |
| POST | `/staff/requeue/{ticketId}` | Put a missed token back in line |
| POST | `/staff/transfer/{ticketId}?serviceId=` | Send to another service |
| PUT | `/counters/{id}/status?status=` | `AVAILABLE` opens the counter, `OFFLINE` closes it |

## Admins

| Method | Path | Purpose |
| :-- | :-- | :-- |
| POST, PUT | `/services`, `/services/{id}` | `{name, description, averageServiceTime, requiredDocuments, active}` |
| POST, PUT | `/counters`, `/counters/{id}` | `{name, serviceId}` |
| GET | `/admin/stats?range=` | `today` or `week`: figures, comparison with the period before, latest activity and warnings |
| GET | `/admin/export?range=` | CSV, one row per ticket |
| GET, POST | `/admin/team` | List or add staff: `{name, email, password, role}` with role `STAFF` or `ADMIN` |

## Live events

`GET /events` keeps the connection open and sends an event named `queue` after every change:

```
event: queue
data: {"type":"CALLED","tokenNumber":"B004","counterName":"Counter 01 - Certificates","serviceId":1}
```

| Type | When |
| :-- | :-- |
| `JOINED` | A token was taken |
| `CALLED`, `RECALLED` | A token was called, or announced again |
| `COMPLETED`, `SKIPPED`, `CANCELLED` | A visit ended |
| `UPDATED` | Anything else: a transfer, a rating, a changed service or counter |

```js
const events = new EventSource('/api/events')
events.addEventListener('queue', (e) => console.log(JSON.parse(e.data)))
```

## Try it from PowerShell

```powershell
$api = 'http://localhost:8080/api'
$login = Invoke-RestMethod "$api/auth/login" -Method Post -ContentType 'application/json' `
  -Body '{"email":"staff@smartqueue.com","password":"staff123"}'
$headers = @{ Authorization = "Bearer $($login.token)" }

Invoke-RestMethod "$api/queue/join" -Method Post -ContentType 'application/json' -Body '{"serviceId":1,"userName":"Asha"}'
Invoke-RestMethod "$api/staff/next?counterId=1" -Method Post -Headers $headers
```
