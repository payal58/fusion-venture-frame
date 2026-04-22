# VentureFrame

Startup readiness platform: assessment → stage detection → AI checklist + roadmap → evidence uploads → advisor review.

## Tech stack

- **Frontend**: Next.js App Router, React, Tailwind, Framer Motion
- **Backend**: Next.js Route Handlers (`app/api/**/route.ts`)
- **Database/Auth/Storage**: Supabase (Postgres + Auth + Storage)
- **AI**: Google Gemini (`@google/generative-ai`)

## What the app does (high level)

- Founder enters context (text + optional upload).
- System generates **adaptive follow-up questions** (AI).
- Founder submits → system stores **stage + score** and generates:
  - **Checklist tasks** (with evidence upload + advisor review)
  - **Roadmap milestones**
- Founder can maintain “My Notebook” snapshots and get **AI guidance** + **canvas feedback** (Markdown supported in UI).

## Local development

### 1) Install

```bash
npm install
```

### 2) Environment variables

Create `.env.local` with:

- **Supabase**
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` (required for the async job runner)
- **Gemini**
  - `GEMINI_API_KEY`
  - `GEMINI_MODEL` (recommended: `gemini-2.0-flash` or `gemini-2.5-flash`)
  - `GEMINI_MODEL_CANDIDATES` (recommended: `gemini-2.5-flash, gemini-2.0-flash`)
- **AI rate limiting (app-side)**
  - `AI_RATE_LIMIT_MODE=pg` (durable limiter using Postgres RPC)
  - `AI_RATE_LIMIT_DISABLED=1` (optional: disable app-side throttling)
- **Async jobs**
  - `AI_JOB_RUNNER_KEY` (required to run `/api/ai/jobs/run`)
  - `AI_JOBS_AUTO_RUN_IN_DEV=1` (optional: auto-tick jobs during local dev)

### 3) Supabase database

In Supabase SQL Editor, run:

1. `database/schema.sql`
2. `database/seed.sql`
3. Migrations (recommended):
   - `database/migrations/0001_ai_rate_limits.sql` (durable AI rate limiting)
   - `database/migrations/0002_ai_jobs.sql` (async job table + claim RPC)
   - `database/migrations/0003_context_history_delete_policy.sql` (allow deleting notebook snapshots)

### 4) Supabase Storage (evidence uploads)

- Create a bucket named **`evidence`**
- Configure access policies. See `database/STORAGE_SETUP.md`.

### 5) Run

```bash
npm run dev
```

Open `http://localhost:3000`.

## Roles

New signups get role `founder` (via trigger). To create consultants/admins:

- Update `profiles.role` to `consultant` or `admin`
- Assign consultants to founders via `consultant_assignments`

## Async AI job runner (important)

Some AI tasks can run asynchronously via `ai_jobs`.

- **Enqueue + poll** (authenticated):
  - `POST /api/ai/jobs`
  - `GET /api/ai/jobs?id=...`

- **Run jobs** (server-side / cron / dev):
  - `POST /api/ai/jobs/run?max=5`
  - requires header: `x-vf-runner-key: <AI_JOB_RUNNER_KEY>`

Example:

```bash
curl -X POST "http://localhost:3000/api/ai/jobs/run?max=5" \
  -H "x-vf-runner-key: <AI_JOB_RUNNER_KEY>"
```

Local dev convenience:
- If `AI_JOBS_AUTO_RUN_IN_DEV=1`, follow-up generation will auto-tick a job-run in the background.

## Routes

| Route | Role | Description |
|-------|------|--------------|
| `/` | Public | Landing |
| `/login`, `/signup` | Public | Auth |
| `/dashboard` | Founder | Overview, stage, links to checklist/roadmap |
| `/questionnaire` | Founder | Multi-step questionnaire, autosave, submit |
| `/tasks` | Founder | Checklist tasks, status, evidence upload |
| `/roadmap` | Founder | Roadmap milestones, mark complete |
| `/resources` | Founder | Resources |
| `/consultant/dashboard` | Consultant | Assigned founders |
| `/consultant/user/[id]` | Consultant | Review founder tasks, approve/reject, feedback |
| `/admin/questionnaire` | Admin | Manage questionnaire and questions |

## Scoring / stage

Stages are stored in `business_stage` and shown as a “phase” label. When classic questionnaire responses exist, scoring can be deterministic; otherwise adaptive MCQs may be AI-scored.

## Common issues

### Gemini 429 quota errors

If you see `429 Too Many Requests` with messages like `limit: 0`, that means **Google-side quota/billing is not enabled** for the project behind your `GEMINI_API_KEY`. App code cannot bypass this.

Fix:
- Ensure the key is from a project with Gemini API access + billing/quota enabled.

### Jobs stuck in `queued`

Jobs won’t run unless a runner is executed:
- call `/api/ai/jobs/run` with the runner key, or enable `AI_JOBS_AUTO_RUN_IN_DEV=1`.

