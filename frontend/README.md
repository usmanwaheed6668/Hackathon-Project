# ExamShield Frontend

A secure, offline-resilient online examination platform built for **Technoverse Web-e-Thon**, covering **Candidate**, **Examiner**, and **Admin** phases.

---

## Setup & Running Locally

```bash
cd examshield-frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

### Environment Files
- `.env.development`: `VITE_API_BASE_URL=https://localhost:7001/api`, `VITE_USE_MOCKS=true` (runs against the built-in mock database and handlers with 300–600ms simulated latency).
- `.env.production`: `VITE_API_BASE_URL=https://localhost:7001/api`, `VITE_USE_MOCKS=false`.

### Production Build
```bash
npm run build
```
SPA fallback rewrites are included in `vercel.json` and `public/_redirects`.

---

## Test Logins (Password: `Demo@123`)

| Role | Email | Notes |
| --- | --- | --- |
| **Admin** | `admin@examshield.test` | Dr. Tariq Mahmood — Platform overview, 14 users, CSV/JSON import, read-only exams & question bank, audit log |
| **Examiner** | `examiner@examshield.test` | Dr. Imran Qureshi — 4 exams (Ongoing, Upcoming, Completed, Draft), live monitor, grant time, grading, results, disputes |
| **Examiner (Isolation)** | `noor.examiner@examshield.test` | Dr. Noor Fatima — Separate exam set to verify examiner isolation |
| **Candidate (Fresh + Result)** | `ali.candidate@examshield.test` | Available exam, Upcoming countdown, Published result + PDF |
| **Candidate (Resume + Dispute)** | `hamza.candidate@examshield.test` | In-progress attempt (`12:00` left, `2/5` answered), Open dispute |
| **Candidate (Accepted Dispute)** | `fatima.candidate@examshield.test` | Accepted dispute (`3.5 -> 5.0`) + score audit history |
| **Candidate (Pending Result)** | `ayesha.candidate@examshield.test` | Submitted exam with "Result pending" |
| **Candidate (Empty State)** | `bilal.candidate@examshield.test` | Zero enrollments (empty dashboard & results) |

Public verification codes at `/verify`:
- `K7M9-P4Q2-R8V3` (Valid)
- `REVK-9999-XXXX` (Revoked)
- `RATE-4290-TEST` (Rate-limit 429 demo)

---

## Dependencies
- **React 18** & **React DOM 18**
- **Vite 6** & **@vitejs/plugin-react**
- **Tailwind CSS v4** (`@tailwindcss/vite`, `@theme inline` tokens)
- **React Router v6** (`react-router-dom`)
- **Axios** (interceptors for auth, `X-Device-Id`, latency measurement, and error normalization)
- **Lucide React** (`1.5px` stroke icons)
- **react-hot-toast** (bottom-right 3s notifications)

---

## Innovation Challenges Addressed

### 5.3 Offline Resilience & Server-Synced Timing
- **Server-Offset Clock (`useServerTimer` / `useServerClock`)**: Computes `offsetMs = Date.parse(serverNow) - Date.now()` on every API response and heartbeat so countdowns never depend on the candidate's local device clock.
- **Monotonic Autosave & Offline Queue (`useAutosave` / `useOfflineQueue`)**: Debounces answer saves (800ms) with monotonic `clientSeq` numbers; on network drop, queues the latest version per question and incidents in `localStorage` (`es_queue_<attemptId>`) and flushes via `/sync` upon reconnection.
- **Safe Submission & Time-Up Handling**: Manual submission is blocked while offline; if the timer expires while offline, the UI holds in a reconnect-pending state until the server confirms submission.
- **Fair Extra Time**: Heartbeat gaps allow examiners in Live Monitor to grant extra minutes capped by server-verified offline duration.

### 5.4 Post-Exam Verification & Grade Dispute Resolution
- **Public Verification Portal (`/verify`, `/verify/:code`)**: Verifies `XXXX-XXXX-XXXX` codes while exposing only exam title, candidate initials, percentage, issue date, and issuer.
- **Candidate Dispute Filing**: Time-bounded dispute submission (`20–1000` chars) with duplicate-open-dispute protection and live countdown.
- **Examiner Resolution & Score Audit Trail**: Examiners inspect the candidate's answer and model answer, accept/reject with mandatory justification, optionally award full marks to all for `AmbiguousQuestion`, and record immutable score history entries.
