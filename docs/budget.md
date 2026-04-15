## Budget (production baseline + AI spend controls)

### Monthly infrastructure (baseline)

These are “order of magnitude” placeholders; exact pricing depends on plan selection and usage.

- **Supabase (Postgres + Auth + Storage)**
  - Recommended: **Pro** tier for production (backups, higher limits).
  - Primary cost drivers: DB compute, storage, and egress for evidence downloads.

- **App hosting (Next.js)**
  - Recommended: **Vercel Pro** (or equivalent) for stable production deploys, analytics, and higher limits.
  - Primary cost drivers: build minutes, serverless invocations, bandwidth.

- **Observability**
  - **Sentry** (or similar) for error reporting (start free; upgrade with volume).
  - Optional: log aggregation (if stdout logs aren’t enough).

### AI spend model (Gemini)

Your AI spend scales with:

- **Followup generation**: per founder per assessment cycle
- **Submission scoring** (if using adaptive scoring): per submission
- **Checklist sync**: per sync invocation
- **Canvas feedback**: per request
- **Guidance**: per dashboard visit (should be cached or rate-limited)

### Spend controls (must-have in production)

- **Per-user/day caps** (hard stop)
  - Example policy:
    - Followups: 3/day
    - Submit: 3/day
    - Checklist sync: 3/day
    - Canvas feedback: 5/day
    - Guidance: 10/day

- **Global/day cap** (institution-wide)
  - If global cap is hit, return a friendly “try again tomorrow” with `Retry-After`.

- **Durable rate limiting**
  - Enabled via `AI_RATE_LIMIT_MODE=pg` using `database/migrations/0001_ai_rate_limits.sql`.

### People/time cost (your job)

For a 6-week push, assume:

- **Primary engineer (you)**: full-time
- Optional contributors:
  - Part-time designer for UX polish
  - Security review (internal checklist or external advisor)

### One-time setup costs (time)

- Staging/prod environments (Supabase + hosting)
- Storage bucket policies + evidence access model
- Runbooks and monitoring setup

