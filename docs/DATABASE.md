# Database

PostgreSQL 15 or newer. The backend creates and extends the tables when it starts.

```mermaid
erDiagram
    USERS |o--o{ TICKETS : "takes"
    QUEUE_SERVICES ||--o{ TICKETS : "is for"
    QUEUE_SERVICES ||--o{ COUNTERS : "is handled at"
    COUNTERS |o--o{ TICKETS : "serves"

    USERS {
        bigint id PK
        varchar name
        varchar email UK
        varchar password "BCrypt hash"
        varchar role "CUSTOMER, STAFF, ADMIN"
    }
    QUEUE_SERVICES {
        bigint id PK
        varchar name
        varchar description
        int average_service_time "minutes"
        varchar required_documents "one per line"
        boolean active
    }
    COUNTERS {
        bigint id PK
        varchar name
        varchar status "AVAILABLE, BUSY, OFFLINE"
        bigint service_id FK
        bigint staff_id "not used yet"
    }
    TICKETS {
        bigint id PK
        varchar token_number "such as B004"
        varchar tracking_code UK
        varchar status
        varchar priority "NORMAL, HIGH, URGENT"
        varchar visitor_name
        varchar visitor_email "optional"
        timestamp created_at
        timestamp effective_at "place in line"
        timestamp called_at
        timestamp completed_at
        int rating "1 to 5"
        varchar feedback
        bigint user_id FK "empty for guests"
        bigint service_id FK
        bigint counter_id FK
    }
```

## Ticket statuses

| Status | Meaning | `completed_at` |
| :-- | :-- | :-- |
| `WAITING` | In line | empty |
| `CALLED` | At a counter | empty |
| `COMPLETED` | Served | when the visit finished |
| `SKIPPED` | Called, but nobody came | when they were skipped |
| `CANCELLED` | The visitor left the line | when they left |
| `EXPIRED` | Left open on an earlier day | when it was closed |

## Token numbers

The first letter of the service name and a number that starts at 001 every day. Services that share a letter share the numbering. A number can therefore appear on several days; `id` and `tracking_code` are always unique.

## Upgrading from version 1

`DataInitializer` does this at the first start, and nothing at later ones:

- Plain-text passwords are replaced by BCrypt hashes. The same passwords keep working, but version 1 can't use the database any more.
- Tickets left open on an earlier day become `EXPIRED`. Tickets without a date count as old.
- Older tickets get a tracking code.
- Services get a starting list of documents, chosen by name.

Back up the database first:

```
pg_dump -U postgres -p 5433 -Fc smart_queue > smart_queue.dump
```

## Useful queries

```sql
-- Average wait per service over the last 7 days, in minutes
SELECT s.name, round(avg(extract(epoch FROM t.called_at - t.created_at) / 60)::numeric, 1) AS wait
FROM tickets t JOIN queue_services s ON s.id = t.service_id
WHERE t.created_at > now() - interval '7 days' AND t.called_at IS NOT NULL
GROUP BY s.name ORDER BY wait DESC;

-- Make an existing account an admin
UPDATE users SET role = 'ADMIN' WHERE email = 'someone@example.com';
```
