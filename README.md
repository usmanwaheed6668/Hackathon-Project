# ExamShield — Secure Examination Management System

ExamShield is a full-stack Secure Examination Management System built for **Technoverse Web-e-Thon**, serving **Admin**, **Examiner**, and **Candidate** workflows from a unified ASP.NET Core (.NET 10) backend and React (Vite + Tailwind) frontend.

## Architecture

- **Frontend (`frontend/`)**: React 19, Vite 6, Tailwind CSS, Axios (in-memory JWT + `HttpOnly` refresh cookie `es_rt` + `X-CSRF: 1`, single-flight 401 refresh, offline IndexedDB/localStorage sync queue).
- **Backend (`backend/`)**: Clean Architecture
  - `src/ExamShield.Core`: Domain entities, exact enums, domain exceptions, `GradingCalculator`, `ExamLifecycleService`, `CsvSanitizer`, `PasswordPolicy`.
  - `src/ExamShield.Infrastructure`: EF Core 10 (`ExamDbContext` with UTC converters, `decimal(7,2)` precision, concurrency tokens), `PasswordHasher<User>`, `TokenService`, `PdfReportService` (QuestPDF + QRCoder), `AttemptExpiryWorker`, `DatabaseSeeder`.
  - `src/ExamShield.Api`: REST controllers for Auth, Preferences, Admin, Examiner, Candidate, Reports/Verification, `GlobalExceptionHandler`, `SecurityHeadersMiddleware`, `MustChangePasswordFilter`, rate limiting, SPA fallback.
  - `tests/ExamShield.Tests`: xUnit unit + `WebApplicationFactory` integration tests against a real relational SQLite database.

## Prerequisites

- .NET 10 SDK
- Node.js 20+ & npm
- SQL Server / SQL Server LocalDB (for `dotnet run` / migrations; tests use relational SQLite)

## Configuration

Copy `backend/src/ExamShield.Api/appsettings.Example.json` to `appsettings.Development.json` (or set environment variables / User Secrets):

- `ConnectionStrings:App`: Application DB connection string (least-privilege user in production; see `backend/database/least-privilege.sql`)
- `ConnectionStrings:Migrator`: Migration DB connection string
- `Jwt:SigningKey`: Random secret >= 32 bytes (never use placeholder in Production)
- `AllowedOrigins`: Allowed CORS origins for frontend dev/prod

## Database Migration & Seeding

From `backend/src/ExamShield.Api`:

```bash
dotnet run -- migrate
dotnet run -- seed --reset
```

### Seeded Demo Accounts (Password: `Demo@123`)

| Role | Email | Notes |
| --- | --- | --- |
| **Admin** | `admin@examshield.test` | Platform overview, user/role management, read-only oversight, audit log |
| **Examiner** | `examiner@examshield.test` | 6 exams (Draft, Upcoming, Ongoing, Completed, Published Results), disputes |
| **Examiner** | `noor.examiner@examshield.test` | 2 exams (ownership isolation verification) |
| **Candidate** | `ayesha.candidate@examshield.test` | Enrolled candidate with ongoing & completed exams + published results |
| **Candidate** | `bilal.candidate@examshield.test` | Clean empty candidate state (0 enrolled exams) |

## Running Locally

1. **Backend**:
   ```bash
   cd backend/src/ExamShield.Api
   dotnet run
   ```
   (Listens on `http://localhost:5000` / `https://localhost:7001` per launch profile)

2. **Frontend** (proxies `/api` to `http://localhost:5000`):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:3000`.

## Running Tests & Production Build

```bash
dotnet build backend/ExamShield.sln --no-restore -m:1 -p:UseSharedCompilation=false
dotnet test backend/ExamShield.sln --no-restore -m:1 -p:UseSharedCompilation=false
npm run --prefix frontend build
```

## Docker Deployment

```bash
docker build -t examshield:latest .
docker run -p 8080:8080 \
  -e ConnectionStrings__App="..." \
  -e Jwt__SigningKey="<at-least-32-byte-secret>" \
  examshield:latest
```

## Implemented Innovation Challenges (Section 05)

- **5.3 Failure-Resilient Examinations:**
  - Server-anchored exam timers with drift correction so local device clock manipulation cannot extend deadlines.
  - Client-side offline queue with monotonic `clientSeq` ordering and batch `/api/attempts/{id}/sync` reconciliation on reconnect (rejecting stale writes and late syncs after deadline + grace, logging `LateSyncRejected`).
  - Heartbeat-tracked `VerifiedOfflineSeconds` and `DeviceResume` detection, enabling examiners to grant **bounded extra time** capped by verified offline duration and policy cap (`ExceedsVerifiedOffline` guard).
- **5.4 Trust & Dispute Resolution:**
  - Post-publication dispute filing within a configurable `DisputeWindowHours` window (`GradingError`, `AmbiguousQuestion`, `TechnicalIssue`) with duplicate-open-dispute prevention.
  - Transparent examiner resolution (Accept with score adjustment, Reject, or **Void for All** which awards full marks across every candidate attempt for a defective question and recalculates totals + report percentages).
  - Immutable `ScoreHistory` and `ExamAuditLogs` trails, plus tamper-evident PDF result reports with QR codes and public `/verify/{code}` verification (supporting revocation on result recall).

