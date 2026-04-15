## 6-week production roadmap (full-time)

### Week 1 — Foundations + staging parity
- **Database**
  - Apply migrations in `database/migrations/` to staging
  - Verify RLS + storage policies for evidence bucket
- **Auth consistency**
  - Standardize token extraction (`getTokenFromRequest`) across routes
- **Staging environment**
  - Create staging Supabase project (or a staging branch DB) and deploy app to staging

**Exit criteria**
- Staging supports: login → assessment → followups → submit → tasks/roadmap/canvas without manual DB fixes.

### Week 2 — Reliability + UX hardening of core founder flow
- Robust autosave (network blips, tab close)
- Better error messages and retry UX for AI endpoints
- Tighten idempotency in AI persistence (avoid duplicate tasks on retries)

**Exit criteria**
- Founders can complete assessment with safe retries; no duplicate spam in checklist/roadmap.

### Week 3 — Cost + abuse control
- Durable rate limiting enabled in prod (`AI_RATE_LIMIT_MODE=pg`)
- Add global caps and per-user caps
- Add admin visibility into AI usage/failures (basic)

**Exit criteria**
- AI endpoints cannot be spammed to create runaway spend.

### Week 4 — Async AI jobs + runner automation
- Move AI-heavy endpoints to async jobs where needed
- Configure runner automation (cron hitting `/api/ai/jobs/run`)
- UX polling states for jobs (queued/running/failed)

**Exit criteria**
- AI generation does not time out user requests; failures are visible and recoverable.

### Week 5 — Institutional operations
- Consultant review queue & assignment workflow
- Admin tools for cohorts/resources/questionnaire management
- Audit trail for consultant/admin actions

**Exit criteria**
- Staff can run the program with minimal engineering help.

### Week 6 — QA + security review + launch
- Load test critical paths (dashboard, tasks list, evidence download)
- Security review (RLS, token handling, storage policies)
- Monitoring + alerting + runbooks
- Production go-live + first cohort onboarding

**Exit criteria**
- Production is monitored, backed up, and has a rollback plan.

