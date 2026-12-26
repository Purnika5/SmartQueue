# Changelog

## 2.0.0 (2026-12-26)

### Added
- Home page with live queue figures, and a guided three-step way to take a token.
- Visitor pages in English, Hindi, Telugu and Tamil.
- Token page with QR code, progress, alerts, printing, leaving the line and ratings.
- Counter desk with keyboard shortcuts, transfers, and putting missed visitors back in line.
- Workspace for admins: comparisons with the period before, latest activity, warnings, ratings, team and CSV export.
- Live updates on every screen through Server-Sent Events.
- Accounts with roles, signed sessions and hashed passwords.
- Documents to bring, shown before joining.
- Automated tests, documentation, `start.bat` and a VS Code task.

### Changed
- New design, with light and dark themes and a layout for phones.
- Priority is a head start instead of a separate lane.
- Waiting times are based on recent visits instead of fixed numbers.
- Token numbers start again every day, and tickets from earlier days are closed.
- The API uses tracking codes for visitors and requires signing in for staff actions. See the [API reference](docs/API.md).
- Database settings moved to `backend/application-local.properties`, which git ignores.

### Fixed
- **Call next** failed whenever two or more people were waiting.
- Anyone could register as an admin, and staff and admin actions needed no sign-in.
- Passwords were stored and returned as plain text.
- "People ahead of you" ignored priority.
- The counter desk lost its current ticket when the page was reloaded.
- The assistant took words such as "provide" for "ID".

### Upgrading
Back up the database first. The first start changes it so that version 1 can no longer sign in. See [Upgrading from version 1](docs/DATABASE.md#upgrading-from-version-1).

## 1.0.0

First version: self-service tokens, staff terminal, display board, admin dashboard and assistant.
