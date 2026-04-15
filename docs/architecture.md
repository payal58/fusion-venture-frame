## Production architecture (implemented foundations)

### Durable AI rate limiting (Postgres)

- **Goal**: consistent limits across server instances and cold starts.
- **How**:
  - Migration: `database/migrations/0001_ai_rate_limits.sql`
  - RPC: `public.check_ai_rate_limit(route_key, max_requests, window_ms)`
  - Server integration:
    - `lib/api-ai-route.ts` uses durable mode when `AI_RATE_LIMIT_MODE=pg`
    - Falls back to in-memory limiter if RPC fails

### Async AI jobs (DB-backed queue)

- **Goal**: move long AI work out of request/response paths to reduce timeouts and allow controlled concurrency.
- **Schema**:
  - Migration: `database/migrations/0002_ai_jobs.sql`
  - Table: `public.ai_jobs`
  - Status: `queued | running | succeeded | failed`
- **APIs**:
  - `POST /api/ai/jobs` enqueue (authenticated user)
  - `GET /api/ai/jobs?id=...` poll (authenticated user)
  - `POST /api/ai/jobs/run` run worker batch (protected by runner key)
- **Runner security**:
  - `POST /api/ai/jobs/run` requires `x-vf-runner-key` to match `AI_JOB_RUNNER_KEY`
  - Runner uses Supabase **service role** (`SUPABASE_SERVICE_ROLE_KEY`)

### Which product actions use async jobs

- **Follow-up generation**:
  - Client calls `POST /api/questionnaire/followups?async=1` with `action: 'generate'`
  - Server enqueues a `followups_generate` job
  - Client polls `/api/ai/jobs?id=...` until succeeded/failed

- **Checklist sync**:
  - API supports `POST /api/founder/checklist-sync?async=1` to enqueue `checklist_sync`
  - (UI can be updated to use async similarly)

### Key environment variables (prod/staging)

- **Supabase**
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` (required for job runner and some admin actions)
- **Gemini**
  - `GEMINI_API_KEY`
  - `GEMINI_MODEL` (optional)
- **Rate limiting**
  - `AI_RATE_LIMIT_MODE=pg` (enables durable mode)
  - `AI_RATE_WINDOW_MS` (default 600000)
  - `AI_RATE_MAX_*` (per route caps)
- **Job runner**
  - `AI_JOB_RUNNER_KEY` (required)

