## Production requirements (University of Windsor, single-tenant, 100 concurrent)

### Scope + assumptions

- **Single tenant**: one institution, no org/program segregation in the DB yet.
- **Auth**: Supabase Auth only.
- **AI**: Gemini is the primary provider.
- **Concurrency target**: ~100 concurrent active users (peak), with AI calls throttled and largely asynchronous.

---

## Functional requirements

### Identity & access

- **R1: Authentication**
  - Users can sign up, log in, log out.
  - Sessions persist across page reloads.

- **R2: Roles**
  - Roles are enforced consistently:
    - **Founder**: access to founder portal only.
    - **Consultant**: access to consultant dashboard + assigned founders.
    - **Admin**: access to admin tools and admin-only downloads.

- **R3: Authorization**
  - A founder **cannot** read or write other founders’ data (including evidence files).
  - Consultants can only access founders assigned to them.

### Founder journey

- **R4: Assessment draft**
  - Founder can enter text; draft autosaves.
  - Founder can upload a supported attachment; text is extracted and snapshot-saved.

- **R5: Follow-up questions**
  - Founder can generate personalized follow-up MCQs.
  - Founder can answer MCQs; answers autosave.

- **R6: Submission**
  - Founder can submit once all MCQs are answered (unless classic questionnaire responses exist).
  - On submit, system stores stage + score and generates checklist + roadmap.

- **R7: Checklist**
  - Founder can view tasks, change task status (pending → in_progress → submitted), and see feedback.

- **R8: Evidence**
  - Founder can upload evidence files to tasks (size/type restricted).
  - Founder can securely view/download their evidence via signed URLs.

- **R9: Roadmap**
  - Founder can view roadmap tasks and mark them complete/incomplete.

- **R10: Canvas + AI feedback**
  - Founder can edit canvas blocks; autosave is reliable.
  - Founder can request AI feedback; feedback persists with snapshots/history.

- **R11: Notebook (context history)**
  - Founder can view/edit snapshots and create new versions.

- **R12: Guidance**
  - Founder dashboard can show a short AI guidance summary.

### Institutional operations (consultant/admin)

- **R13: Review workflow**
  - Consultant can approve/reject submitted tasks and provide feedback.
  - Admin can view evidence and intervene when needed.

- **R14: Content management**
  - Admin can manage the active questionnaire and questions.
  - Admin/consultants can manage resources (links/files/text).

- **R15: Onboarding**
  - Admin can onboard a cohort (initially manual OK, but with a documented playbook).

---

## Non-functional requirements

### Reliability + scalability

- **NFR1: Concurrency**
  - Platform remains usable with ~100 concurrent founders.
  - AI features are protected by rate limits and concurrency caps.

- **NFR2: Latency**
  - Non-AI endpoints: p95 < 500ms (excluding cold starts).
  - AI requests: do not block UI; use async jobs where needed.

- **NFR3: Idempotency**
  - Retried AI requests must not duplicate checklist/roadmap items.
  - Evidence upload retries must not create unbounded duplicates.

### Security + privacy

- **NFR4: RLS**
  - Supabase RLS policies must be least-privilege for all founder-owned tables.

- **NFR5: Token handling**
  - APIs accept a consistent session token source (cookie + Authorization header).

- **NFR6: File safety**
  - File type/size validation is enforced server-side.
  - Malware scanning approach is defined and can be rolled out.

### Observability + operations

- **NFR7: Monitoring**
  - Errors are captured (frontend + backend) with stack traces and user/session context.
  - AI usage and AI failure rates are measurable.

- **NFR8: Auditability**
  - Admin/consultant actions are auditable (who did what, when).

### Delivery + maintenance

- **NFR9: Environments**
  - Staging mirrors production (schema, env vars, storage policies).

- **NFR10: Migrations**
  - Database changes are versioned and replayable.

