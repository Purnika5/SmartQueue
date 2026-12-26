# Security

## What is protected

| Area | How |
| :-- | :-- |
| Passwords | Stored as BCrypt hashes and never returned by the API |
| Sessions | Signed tokens (JWT, HS256) that last 12 hours, sent in a header and not a cookie |
| Access | Checked on every request. The role comes from the database, so changes apply at once |
| Sign-up | Always creates a customer. Only an admin can add staff and admins |
| Visitors' tickets | Opened with a random 10-character code, not a guessable number |
| Hall display and live events | Token numbers only, never names |
| CSV export | Names that look like formulas are made harmless for spreadsheets |
| Private settings | In `backend/application-local.properties`, which git ignores |

## Who can do what

| | Visitor | Staff | Admin |
| :-- | :-: | :-: | :-: |
| Take, follow, cancel and rate a token | ✓ | ✓ | ✓ |
| Run a counter, open and close it | | ✓ | ✓ |
| See names of people in line | | ✓ | ✓ |
| Figures and CSV export | | | ✓ |
| Change services, counters and team | | | ✓ |

## Before real use

- [ ] Add your own admin on the **Team** page, then remove the demo accounts: `DELETE FROM users WHERE email IN ('admin@smartqueue.com', 'staff@smartqueue.com');` Keep at least one admin and one staff account, or the demo ones are added again at the next start.
- [ ] Set `JWT_SECRET` to a random value of 32 characters or more.
- [ ] Give the backend its own database user with a strong password, not `postgres`.
- [ ] Serve the site over HTTPS. Alerts also need it, on any address other than `localhost`.
- [ ] Publish only the web server. Keep ports 8080 and 5432 or 5433 closed to the outside.
- [ ] Limit sign-in attempts and tokens per visitor at the web server (see [Deployment](DEPLOYMENT.md#3-put-a-web-server-in-front)).
- [ ] Schedule database backups.

## Known limits

- The backend doesn't slow down repeated sign-in attempts by itself.
- Sessions can't be ended early one by one. Changing `JWT_SECRET` ends all of them.
- Visitors choose their own priority. Staff should check it at the counter.
- With a Gemini key, visitors' questions are sent to Google.

## Reporting a problem

Please don't open a public issue for a security problem. Use **Security → Report a vulnerability** on GitHub if it is available, or contact the repository owner directly.
