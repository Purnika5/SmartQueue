# Testing

## Backend

```powershell
cd backend
.\mvnw.cmd test
```

| Tests | What they check | Database |
| :-- | :-- | :-- |
| `QueueMathTests` | Wait estimates, matching questions to services, safe CSV cells | no |
| `TokenServiceTests` | Sessions: changed, foreign and expired tokens are refused | no |
| `BackendApplicationTests` | The whole backend: order of the line, priority, transfers, ratings, access rules, and many counters and visitors at once | yes |

The database tests are skipped unless `TEST_DB_URL` points to a database made for them. They leave their data behind, so never use a real one.

```powershell
psql -U postgres -p 5433 -c "CREATE DATABASE smart_queue_test"
$env:TEST_DB_URL = 'jdbc:postgresql://localhost:5433/smart_queue_test'
.\mvnw.cmd test
```

The user name and password come from `application-local.properties`.

## Website

```
cd frontend
npm run lint
npm run build      # also checks the types
```

A missing translation is a type error, so the build finds it.

## By hand

Open three windows: a visitor page, the counter desk and the hall display.

1. Take a token. It appears in the line on the desk.
2. Call it. The visitor page shows the counter, and the display highlights the token.
3. Mark it as missed, put it back in line and call it again.
4. Send it to another service and call it there. It keeps its number.
5. Finish it, then rate the visit. The rating appears on the **Ratings** page.
6. Repeat step 1 at phone width and in another language.
