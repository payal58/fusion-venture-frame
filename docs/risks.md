## Current limitations + mitigation plan

### Reliability / scaling

- **Risk**: AI work in request handlers can time out and cause spiky latency.
  - **Mitigation**: async jobs via `ai_jobs` + runner endpoint, with client polling.

- **Risk**: “thundering herd” on dashboard (multiple parallel API calls per user).
  - **Mitigation**: batch endpoints (future), client-side caching, stagger non-critical calls.

### Security

- **Risk**: inconsistent token handling across API routes leads to accidental 401s or misconfigured endpoints.
  - **Mitigation**: standardize on `getTokenFromRequest` everywhere.

- **Risk**: storage access mistakes can leak evidence files.
  - **Mitigation**: private bucket + signed URLs; enforce ownership checks in download endpoints; verify storage policies.

- **Risk**: uploads could contain malware.
  - **Mitigation**: size/type allowlists (already), plus async malware scanning + quarantine plan.

### Data / migrations

- **Risk**: schema drift and “missing migration” runtime errors.
  - **Mitigation**: versioned migrations under `database/migrations/` and staging parity checks before deploy.

### Cost / abuse

- **Risk**: AI endpoints can be spammed and create runaway spend.
  - **Mitigation**: durable rate limiting + per-user and global caps; admin visibility into AI usage/failures.

### UX

- **Risk**: async job UX can confuse users if no progress indicators exist.
  - **Mitigation**: explicit queued/running states, polling with timeouts, clear retry actions, and persistence of last successful results.

