# VentureFrame — Project Handover Document

This document is intended to onboard a new engineer with **no prior exposure** to VentureFrame. It describes the product, architecture, codebase, data model, APIs, AI integration, and operational considerations as implemented in this repository.

> **Scope note / assumptions**
>
> - This handover is derived from repository contents (notably `README.md`, `database/schema.sql`, `app/api/**`, `lib/**`, and key UI pages/components).  
> - Where deployment/CI/testing details are not present in-repo, I state explicit assumptions.

---

## 1. Project Overview

### Purpose of the project
**VentureFrame** is a startup readiness and execution platform that guides founders from an initial assessment to an actionable, evidence-backed execution plan.

### Problem it solves
Early-stage founders often struggle to translate vague ideas into:
- A clear “where am I?” diagnosis (business stage)
- A prioritized checklist of next actions
- A roadmap of milestones
- A feedback loop with evidence and advisor review

VentureFrame creates a **structured workflow** where founders submit context, answer a short personalized quiz, and receive AI-generated tasks/roadmap they can execute and prove with uploads.

### Target users / stakeholders
- **Founders (primary)**: take assessment, receive tasks/roadmap, upload evidence, iterate.
- **Consultants (reviewers)**: view assigned founders, review evidence, approve/reject with feedback.
- **Admins**: manage questionnaires/questions, monitor activity, manage resources, schedule meetings.

### Key features and capabilities
- **Adaptive assessment**: AI-generated multiple-choice follow-up questions.
- **Stage + score**: persisted per founder (latest submission) in `business_stage`.
- **AI-generated checklist + roadmap**: tailored tasks/milestones with stable keys and dedupe logic.
- **Evidence uploads**: stored in Supabase Storage, tracked in DB, downloaded via signed URLs.
- **Advisor review**: consultant can approve/reject submitted tasks and leave feedback.
- **Notebook snapshots** (“My Notebook”): versioned founder context history used for better AI outputs.
- **Business Model Canvas**: founder input + AI feedback with feedback snapshot history.
- **Async AI job runner**: queue + claim + run for long-running AI tasks.
- **AI rate limiting**: in-memory by default; optional durable Postgres/RPC limiter.

### High-level workflow / user journey
1. Founder signs up → profile row auto-created with role `founder`.
2. Founder drafts business context in the assessment flow and optionally creates “Notebook” snapshots.
3. Founder generates adaptive MCQs (sync or async).
4. Founder answers MCQs and submits the assessment.
5. System computes score/stage, stores it, then generates checklist tasks + roadmap items.
6. Founder executes tasks, uploads evidence, and marks tasks submitted.
7. Consultant reviews tasks and approves/rejects with feedback.
8. Founder iterates; they can also request AI feedback on their Business Model Canvas.

---

## 2. System Architecture

### End-to-end architecture explanation
VentureFrame is a **single Next.js App Router** application that contains:
- **Frontend** pages/components (React) in `app/**` and `components/**`
- **Backend** API as **Next.js Route Handlers** in `app/api/**/route.ts`
- **Database/Auth/Storage** via **Supabase** (Postgres + Auth + Storage)
- **AI** via **Google Gemini** for JSON (questions/plans/scoring) and text (canvas feedback)
- Optional async execution via a **job table + runner endpoint**

### Architecture diagram (text description)
- **Browser (Founder/Consultant/Admin UI)**
  - uses `supabase-js` for auth session + token refresh
  - calls internal API routes with `Authorization: Bearer <access_token>`
  - can also set an HttpOnly cookie `vf_jwt` via `/api/auth/session` (server token fallback)
- **Next.js server (Route Handlers)**
  - validates user via Supabase using token from header/cookie
  - reads/writes Postgres tables (RLS enforced)
  - uploads/reads evidence in Supabase Storage (signed URLs for downloads)
  - calls Gemini for:
    - adaptive MCQs (JSON)
    - scoring (JSON)
    - checklist + roadmap plan (JSON)
    - canvas feedback (Markdown text)
- **Supabase**
  - Postgres tables for profiles, submissions, tasks, evidence, reviews, etc.
  - Auth users managed by Supabase; app-specific user data in `public.profiles`
  - Storage bucket `evidence` for uploads
- **Async job runner (optional)**
  - `/api/ai/jobs` to enqueue jobs (authenticated)
  - `/api/ai/jobs/run` to claim+run jobs (runner key required; uses service-role access)

### Components and responsibilities (key modules)
- **Client auth hook**: `lib/auth.ts` (`useAuth()`) synchronizes session and loads `profiles.role`.
- **Server Supabase client & token extraction**: `lib/supabase-server.ts`
  - `getTokenFromRequest()` extracts Bearer token or cookie `vf_jwt`.
  - `createServerSupabaseClient()` creates an anon-key client scoped to that token (RLS applies).
  - `createServiceRoleSupabaseClient()` creates privileged client for worker-like tasks (bypasses RLS).
- **AI integration**: `lib/gemini.ts`
  - model candidate fallback, JSON extraction, 429 retry, disables models on 404.
- **AI route utilities**: `lib/api-ai-route.ts`
  - `enforceAiRateLimit()` (in-memory or durable RPC) and consistent AI error payloads.
- **Assessment + plan orchestration**
  - MCQ generation: `app/api/questionnaire/followups/route.ts`
  - submission + scoring + plan: `app/api/questionnaire/submit/route.ts`
- **Plan persistence**: `lib/ai-checklist-plan.ts`
  - stable `ai_key`, dedupe against existing tasks, preserve progress.
- **Evidence upload + signed download**
  - upload: `app/api/evidence/route.ts`
  - download: `app/api/evidence/download/route.ts`
- **Async job system**
  - queue ops: `lib/ai-jobs.ts` and `app/api/ai/jobs/route.ts`
  - worker: `lib/ai-job-runner.ts` and `app/api/ai/jobs/run/route.ts`

### Data flow between components (golden paths)

#### Adaptive MCQ generation
1. UI calls `POST /api/questionnaire/followups` with `response_set_id`.
2. Server loads draft context from `response_sets` and snapshot archive from `response_set_context_history`.
3. Server calls Gemini to produce strict JSON MCQs (`lib/adaptive-assessment.ts`).
4. Server normalizes/dedupes questions and saves to `response_sets.ai_followup_questions`.

#### Assessment submission → stage/score → AI plan → persisted tasks/roadmap
1. UI calls `POST /api/questionnaire/submit` with `response_set_id` (+ optional followup Q/A).
2. Server:
   - computes score/stage from DB responses if present; otherwise uses Gemini scoring on MCQs
   - upserts `business_stage`
   - prunes only **pending** AI tasks to avoid clutter while preserving started work
   - fetches existing tasks/milestones + evidence counts and includes them in the AI prompt
   - calls Gemini to generate a plan (checklist + roadmap), then persists only *new* items by stable key
   - clears draft `business_plan_*` fields on response set post-submit

#### Evidence upload + download
1. UI uploads a file (multipart) to `POST /api/evidence` with `user_task_id`.
2. Server validates type/size, uploads to Storage bucket `evidence`, inserts `task_evidence` row.
3. UI requests `GET /api/evidence/download?id=<evidenceId>` for a signed URL.

#### Consultant review
1. Consultant views founder tasks (assignment-based).
2. Consultant updates a task to `approved` or `rejected` via `PATCH /api/checklist/:taskId`.
3. Server updates `user_checklist_tasks` and upserts `submission_reviews`.

### External services / APIs used
- **Supabase**: Postgres, Auth, Storage.
- **Google Gemini**: via `@google/generative-ai` (JSON + text generation).
- Dependency present but not required for core flows: **OpenAI** (`openai` package) (assumption: experimentation/future work).

---

## 3. Tech Stack

### Frontend
- **Next.js (App Router)** (`app/`)
- **React 19**
- **Tailwind CSS v4**
- **Framer Motion**
- **Markdown rendering**: `react-markdown` + `remark-gfm`

State is mostly local (hooks); auth state is centralized in `useAuth()`.

### Backend
- **Next.js Route Handlers** (`app/api/**/route.ts`)
- Pattern: authenticate → query Supabase → optional AI call → return JSON
- **Structured JSON logs** via `lib/logger.ts`

### Database
- **Supabase Postgres**
- Schema defined in `database/schema.sql` and evolved via `database/migrations/*.sql`
- Heavy reliance on **RLS**; helper functions `is_admin()` and `is_admin_or_consultant()` are `SECURITY DEFINER`.

### AI/ML
- **Gemini** for:
  - JSON: adaptive MCQs, scoring, checklist/roadmap plan
  - text: Business Model Canvas feedback
- Fallback model list via `GEMINI_MODEL` + `GEMINI_MODEL_CANDIDATES`

### DevOps / Infra (inferred)
- Likely deployed on **Vercel** or similar serverless platform (repo has server bundling hints in `next.config.ts`).
- Supabase is managed externally.
- CI/CD not defined in repo (assumption: provider-managed deploy on push).

---

## 4. Codebase Structure

### Top-level layout (high signal)
- `app/`
  - route groups: `app/(founder)`, `app/admin`, `app/consultant`
  - API routes: `app/api/**/route.ts`
- `components/` reusable UI
- `lib/` platform logic (auth, DB, AI, scoring, jobs, logging)
- `database/` schema, seed, migrations, storage setup docs

### Key files and responsibilities
- `README.md`: dev setup, env vars, route map, job runner usage, common issues.
- `lib/supabase.ts`: browser Supabase client (anon key).
- `lib/supabase-server.ts`: server clients + token extraction + service role client.
- `lib/auth.ts`: client `useAuth()` hook (user + profile + role + access token helper).
- `lib/gemini.ts`: Gemini wrapper with retries and JSON parsing.
- `lib/adaptive-assessment.ts`: adaptive MCQ prompt + scoring prompt + normalization.
- `lib/ai-checklist-plan.ts`: plan prompt + persistence logic with stable keys and dedupe.
- `app/api/questionnaire/*`: assessment-related endpoints (draft, followups, submit, history).
- `app/api/checklist/*`, `app/api/roadmap/*`, `app/api/evidence/*`: execution workflow.
- `app/api/ai/jobs/*` + `lib/ai-job-runner.ts`: async AI infrastructure.

### Entry points
- **Frontend**: Next.js pages under `app/` (each `page.tsx` is a route entry).
- **Backend**: Next.js route handlers under `app/api/`.

---

## 5. Core Functionalities (Deep Dive)

### Feature A — Adaptive assessment (follow-up MCQs)

#### What it does
Generates **exactly 6** plain-language multiple-choice questions tailored to the founder’s context.

#### How it works (step-by-step)
1. UI calls `POST /api/questionnaire/followups` with `response_set_id`.
2. Route loads:
   - current draft context from `response_sets.business_plan_text`
   - up to 3 snapshot rows from `response_set_context_history` (“snapshot archive”)
3. Route calls `generateAdaptiveQuestionnaireJson()` in `lib/adaptive-assessment.ts` (Gemini JSON generation).
4. Questions are normalized and validated (`normalizeMcqList()`):
   - ensures IDs exist
   - ensures 2–4 options with labels
   - pads options to 4 with “Not sure yet”
5. Dedupe questions by lowercased question text; keep up to 6.
6. Persist on `response_sets.ai_followup_questions` and clear `ai_followup_answers`.

#### Key functions/modules involved
- `app/api/questionnaire/followups/route.ts`
- `lib/adaptive-assessment.ts`:
  - `buildAdaptiveQuestionnairePrompt()`
  - `generateAdaptiveQuestionnaireJson()`
  - `normalizeMcqList()`

#### Edge cases handled
- **Missing context**: returns `400` with `code: MISSING_CONTEXT`.
- **Too few questions**: returns `500` with `code: INSUFFICIENT_QUESTIONS`.
- **Async mode**: supports `x-vf-async: 1` or `?async=1`:
  - de-dupes queued jobs for the same response set before enqueue
  - optionally auto-ticks a worker run in dev via `AI_JOBS_AUTO_RUN_IN_DEV=1`

#### Dependencies
- Supabase tables: `response_sets`, `response_set_context_history`, `ai_jobs` (if async)
- Gemini: `GEMINI_API_KEY`, `GEMINI_MODEL*` envs

---

### Feature B — Assessment submission (score + stage + AI plan)

#### What it does
Finalizes a submission and produces:
- readiness **score** (\(0\)–\(100\))
- **stage** (`idea` | `validation` | `early_revenue` | `growth`)
- AI-generated **checklist tasks** + **roadmap milestones**, persisted for the founder

#### How it works (step-by-step)
1. UI calls `POST /api/questionnaire/submit` with `response_set_id` and optionally `followup_questions`/`followup_answers`.
2. Route verifies the response set exists and is owned by the authenticated user.
3. If response set is already `submitted`:
   - return existing `business_stage` for idempotency.
4. Load DB responses from `responses` for deterministic scoring *if present*.
5. Load the newest snapshot row (for `snapshotArchive` text included in AI prompts).
6. **Compute score/stage**:
   - If DB responses exist: deterministic score + stage mapping (`lib/stage-engine.ts`).
   - Else: validate adaptive MCQs are all answered, then call Gemini scoring (`scoreAssessmentWithGemini()`).
7. Mark response set as `submitted` and upsert `business_stage`.
8. Prune existing **pending** AI-generated checklist tasks (preserves started/reviewed tasks).
9. Fetch existing checklist + roadmap + evidence counts.
10. Fetch structured founder context (`getMergedFounderContextForAi()`).
11. Call Gemini to generate a plan (`generatePlanWithGemini()`).
12. Persist plan:
    - only inserts NEW tasks/milestones by stable key (`ai_key`)
    - updates `business_stage.inferred_industry` and `stage_rationale` if provided by AI
13. Clear draft fields on response set (`business_plan_text`, `business_plan_file_name`, `business_plan_storage_path`) after successful submission.

#### Key functions/modules involved
- `app/api/questionnaire/submit/route.ts`
- `lib/adaptive-assessment.ts` (`scoreAssessmentWithGemini()`)
- `lib/stage-engine.ts` (`calculateTotalScore()`, `getStageFromScore()`) (deterministic path)
- `lib/ai-checklist-plan.ts`:
  - `deleteNotStartedAiChecklistTasks()`
  - `generatePlanWithGemini()`
  - `persistAiGeneratedPlan()`
- `lib/founder-context.ts` (`getMergedFounderContextForAi()`)

#### Edge cases handled
- **Already submitted**: returns `{ already_submitted: true }` with existing stage data.
- **Missing followup answers** (adaptive path): blocks submission with `400`.
- **AI failures**: consistent error payloads via `jsonAiFailure()`; often indicates whether assessment and stage were persisted.
- **Partial failure risk**: it’s possible for stage to be saved but plan persistence to fail; the route returns a `500` with `assessment_submitted: true`.

#### Dependencies
- Supabase tables: `response_sets`, `responses`, `questions`, `business_stage`, `user_checklist_tasks`, `user_roadmap_tasks`, `task_evidence`
- Gemini

---

### Feature C — Checklist tasks + evidence uploads + consultant review

#### What it does
Founders execute AI-generated tasks, upload proof, and submit for review. Consultants can approve/reject and leave feedback.

#### How it works (step-by-step)
1. Founder UI calls `GET /api/checklist` to load tasks + evidence list.
2. Founder changes status (e.g., `pending → in_progress → submitted`) via `PATCH /api/checklist/:taskId`.
3. Founder uploads evidence via `POST /api/evidence` (multipart form):
   - storage upload: `evidence/<userId>/<taskId>/<timestamp>.<ext>`
   - DB row insert in `task_evidence`
4. Founder downloads evidence using `GET /api/evidence/download?id=<evidenceId>` which returns a signed URL.
5. Consultant patches tasks to `approved` or `rejected`:
   - route sets review fields and upserts a row into `submission_reviews`.

#### Key functions/modules involved
- List tasks: `app/api/checklist/route.ts`
- Patch task: `app/api/checklist/[taskId]/route.ts`
- Evidence upload: `app/api/evidence/route.ts` + `lib/upload-validation.ts`
- Evidence download: `app/api/evidence/download/route.ts`
- UI: `app/(founder)/tasks/page.tsx`, `components/ChecklistTaskCard.tsx`

#### Edge cases handled
- Upload validation rejects unsupported/unsafe uploads.
- Evidence download checks ownership before signing.
- Download path compatibility tries with/without `evidence/` prefix.
- Consultant updates set `consultant_id` and `reviewed_at` only on approve/reject.

#### Dependencies
- Supabase Storage bucket: `evidence`
- Tables: `user_checklist_tasks`, `task_evidence`, `submission_reviews`, `consultant_assignments`, `profiles`

---

### Feature D — Roadmap milestones

#### What it does
Displays milestones and lets founders mark them complete.

#### How it works
- UI loads `GET /api/roadmap`.
- UI toggles `completed` via `PATCH /api/roadmap/:taskId`.

#### Key code
- `app/api/roadmap/route.ts`
- `app/api/roadmap/[taskId]/route.ts`
- `app/(founder)/roadmap/page.tsx`

---

### Feature E — Notebook / context history (“My Notebook”)

#### What it does
Stores **versioned** snapshots of founder context (text/file name/notes) to:
- help founders track iteration over time
- provide better AI grounding by including prior snapshots in prompts

#### How it works
- `GET /api/questionnaire/context-history`
  - `?scope=all` returns all snapshots for the user
  - or `?response_set_id=...` returns snapshots for a response set
- `POST` inserts a new snapshot row (does not overwrite old rows).
- `PATCH` edits an existing snapshot row.
- `DELETE` deletes a snapshot row (policy added by migration).

#### Edge cases handled
The route has compatibility behavior if the `notes` column is missing (older DBs): it retries without referencing `notes`.

#### Key code
- `app/api/questionnaire/context-history/route.ts`

---

### Feature F — Business Model Canvas + AI feedback

#### What it does
Founders fill out a Business Model Canvas (BMC) and request structured feedback in Markdown.

#### How it works (step-by-step)
1. Founder calls `POST /api/canvas/ai-feedback` with `blocks` or uses saved blocks from `business_model_canvases`.
2. Route loads:
   - current draft business context (latest response set)
   - last ~5 saved snapshots
   - latest assessment MCQ Q&A
3. Route composes a “startup coach” prompt and calls `generateTextWithGemini()`.
4. Persists `ai_feedback` and appends an entry to `feedback_snapshots` (keeps up to 25).

#### Key code
- `app/api/canvas/ai-feedback/route.ts`
- `lib/bmc.ts` (block definitions)

---

### Feature G — Async AI job runner

#### What it does
Allows certain AI operations to run asynchronously to reduce request latency and avoid serverless timeouts.

#### How it works
- Enqueue: `POST /api/ai/jobs` inserts into `ai_jobs`.
- Poll: `GET /api/ai/jobs?id=...`.
- Run: `POST /api/ai/jobs/run?max=5`:
  - requires header `x-vf-runner-key` that matches `AI_JOB_RUNNER_KEY`
  - uses a **service role** Supabase client to claim queued jobs via RPC `claim_ai_jobs`
  - runs supported job types:
    - `followups_generate`
    - `checklist_sync`

#### Key code
- `lib/ai-jobs.ts` (enqueue, get, claim, mark succeeded/failed)
- `lib/ai-job-runner.ts` (job handlers)
- `app/api/ai/jobs/route.ts`, `app/api/ai/jobs/run/route.ts`

#### Important correctness safeguards
- Followups job will NOT overwrite questions if they already exist (prevents late jobs from wiping user answers).
- `checklist_sync` deletes not-started AI tasks before generating a refreshed plan.

---

## 6. Data Layer

### Database schema (tables, relationships)
The authoritative baseline is `database/schema.sql`. High-signal entities:

#### Auth & user profile
- `auth.users` (Supabase)
- `public.profiles` (app user extension)
  - `role` enum: `founder | consultant | admin`
  - trigger `handle_new_user()` auto-creates profile row on signup.

#### Questionnaire & submissions
- `questionnaires`, `questions`
- `response_sets`
  - stores draft/submitted state and AI followups (questions + answers)
  - **Note**: baseline schema has `UNIQUE(user_id, questionnaire_id)` (one active response set per questionnaire per user).
- `responses` (classic question responses)
- `business_stage` (stage + score + inferred industry + rationale)
- `response_set_context_history` (versioned snapshots / “My Notebook”)

#### Execution (tasks, roadmap, evidence, review)
- `user_checklist_tasks`
  - status enum: `pending | in_progress | submitted | approved | rejected`
  - AI tasks are distinguished by `template_id IS NULL`
  - stable key stored in `ai_key` (used for dedupe)
- `task_evidence` (storage path + file metadata per task)
- `user_roadmap_tasks` (AI roadmap items; `template_id IS NULL` for AI-only view)
- `submission_reviews` (consultant approve/reject record)

#### Consultant/Admin coordination
- `consultant_assignments`
- `scheduled_meetings`
- `resources`

#### Canvas
- `business_model_canvases` with `blocks`, `ai_feedback`, and `feedback_snapshots`

#### RAG (present in schema)
- `rag_documents`, `rag_chunks`, `match_rag_chunks()`
  - **Assumption**: schema is prepared for RAG, but end-to-end ingestion/query UI is not fully wired in the reviewed routes.

### Data models and validation
- TypeScript types in `lib/types.ts` (and component-local interfaces).
- Upload validation is centralized in `lib/upload-validation.ts`.
- AI output validation is done in code via normalization and defensive parsing (e.g., `normalizeMcqList`, JSON extraction in `lib/gemini.ts`).

### Data flow (read/write operations)
- Most reads/writes happen in API routes using Supabase clients:
  - **RLS enforced** for user-scoped access with anon client + Bearer token.
  - **Service role** used for:
    - job claiming/execution
    - more robust signed URL creation in evidence download

### Caching / optimization
- No explicit cache layer. The main “optimization” mechanisms are:
  - AI rate limiting
  - async jobs for long-running AI actions
  - dedupe-by-key when persisting AI-generated tasks/roadmap

---

## 7. APIs & Integrations

### Internal API endpoints (high-signal map)

#### Auth/session
- `GET /api/auth/session`
  - returns `{ user: { ...supabaseUser, profile } }` or 401
- `POST /api/auth/session`
  - sets HttpOnly cookie `vf_jwt` to the provided token

#### Assessment
- `POST /api/questionnaire/followups`
  - actions:
    - `generate` (default): generate and persist MCQs
    - `save_answers`: persist answers to `response_sets.ai_followup_answers`
  - async mode:
    - header `x-vf-async: 1` or query `?async=1`
- `POST /api/questionnaire/submit`
  - finalizes response set, computes stage/score, generates plan, persists tasks/roadmap

#### Stage
- `GET /api/stage`: latest `business_stage` for the user

#### Checklist & evidence
- `GET /api/checklist`: list tasks + evidence
- `PATCH /api/checklist/:taskId`: update task (founder or consultant; consultant can approve/reject)
- `POST /api/evidence`: upload evidence file
- `GET /api/evidence/download?id=...`: returns signed URL

#### Roadmap
- `GET /api/roadmap`
- `PATCH /api/roadmap/:taskId`

#### Canvas
- `POST /api/canvas/ai-feedback`

#### Async jobs
- `POST /api/ai/jobs`: enqueue
- `GET /api/ai/jobs?id=...`: poll
- `POST /api/ai/jobs/run?max=...`: runner-only endpoint (secret header required)

#### Consultant/Admin examples
- `GET /api/consultant/founders`
- `GET /api/admin/submissions` (admin activity summary)

### External APIs used
- Supabase (Auth/Postgres/Storage)
- Gemini (server-side only)

### Authentication and authorization
- **Auth**: Supabase access token.
- **Token sources**:
  - `Authorization: Bearer <token>` (preferred; freshest token)
  - cookie `vf_jwt` (fallback for server requests)
- **Authorization**:
  - largely enforced by Supabase RLS
  - some explicit role checks in routes (e.g., founders-only canvas feedback; admin-only routes via `requireAdmin`)

### Error handling patterns
- Standard errors: JSON with `{ error }` and appropriate HTTP status.
- AI routes:
  - use `enforceAiRateLimit()` early
  - use `jsonAiFailure()` / `jsonAiSuccess()` for consistent logs and payload shapes

---

## 8. AI / Agentic Components (as implemented)

### Model(s) used
- Google Gemini via `@google/generative-ai`
- Config:
  - `GEMINI_MODEL` (primary)
  - `GEMINI_MODEL_CANDIDATES` (fallback list)
  - defaults in code include `gemini-2.0-flash` and `gemini-2.5-flash`

### Prompt design and orchestration
- **Adaptive MCQs**:
  - strict JSON schema and beginner-friendly language constraints
  - exactly 6 questions, 4 options each
- **Scoring**:
  - strict JSON output (`score`, `stage`, `inferred_industry`, `stage_rationale`)
- **Plan generation**:
  - strict JSON output with `checklist[]` and `roadmap[]`
  - requires stable snake_case keys
  - includes existing checklist/roadmap + statuses + evidence_count so AI avoids repeats and respects progress
  - includes “Upload proof” guidance so tasks are evidence-driven
- **Canvas feedback**:
  - Markdown output with required sections and length constraint

### Context management strategy
AI prompts include a merged context derived from:
- current draft `response_sets.business_plan_text` (if present)
- snapshot archive from `response_set_context_history`
- adaptive MCQ Q&A (latest response set)
- structured founder startup profile + profile hints (if present)

### Limitations and failure handling
- **Gemini quota/billing**: 429s may indicate quota/billing not enabled; code cannot fix (documented in `README.md`).
- **Model not found**: 404 disables that model name for runtime and tries next candidate.
- **JSON fragility**:
  - `lib/gemini.ts` strips code fences, extracts JSON substrings, retries with stricter instructions.
- **Rate limiting**:
  - default in-memory window; optional durable Postgres limiter via RPC.

---

## 9. Setup & Installation

### Prerequisites
- Node.js (LTS recommended)
- npm
- Supabase project with Postgres + Auth + Storage
- Gemini API key (project with Gemini access and billing/quota enabled)

### Environment variables
Create `.env.local` with at least:

#### Supabase
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (required for async job runner and improves signed URL creation)

#### Gemini
- `GEMINI_API_KEY`
- `GEMINI_MODEL` (recommended: `gemini-2.0-flash` or `gemini-2.5-flash`)
- `GEMINI_MODEL_CANDIDATES` (e.g. `gemini-2.5-flash, gemini-2.0-flash`)

#### AI rate limiting
- `AI_RATE_LIMIT_MODE=pg` (durable limiter via Postgres RPC)
- `AI_RATE_LIMIT_DISABLED=1` (optional)
- Optional max overrides:
  - `AI_RATE_MAX_SUBMIT`, `AI_RATE_MAX_FOLLOWUPS`, `AI_RATE_MAX_GUIDANCE`, `AI_RATE_MAX_CANVAS`, `AI_RATE_MAX_SYNC`

#### Async jobs
- `AI_JOB_RUNNER_KEY` (required for `/api/ai/jobs/run`)
- `AI_JOBS_AUTO_RUN_IN_DEV=1` (optional dev-only convenience)

### Local setup steps
1. Install dependencies:
   - `npm install`
2. Set `.env.local`.
3. Initialize Supabase DB:
   - run `database/schema.sql`
   - run `database/seed.sql`
   - apply migrations in `database/migrations/*.sql` (recommended to apply all, in order)
4. Storage setup:
   - create bucket `evidence`
   - configure policies per `database/STORAGE_SETUP.md`
5. Run:
   - `npm run dev`
   - open `http://localhost:3000`

---

## 10. Deployment

### Deployment architecture (inferred)
- Next.js app deployed to a serverless hosting provider (likely Vercel; not explicitly configured here).
- Supabase is the managed backend (DB/Auth/Storage).
- Gemini API key is configured as a server secret in hosted environment.

### Environments (assumptions)
- `dev`: local
- `staging`: hosted preview with separate Supabase project
- `prod`: hosted production with production Supabase project

### CI/CD pipeline (assumption)
No in-repo CI config was identified in the reviewed files. Assumed deployment is provider-managed (e.g., Vercel deploy on git push).

### Monitoring/logging setup
Server uses structured JSON logs via `lib/logger.ts`, which typically show up in hosting provider log streams.

---

## 11. Testing

### Current testing strategy
No dedicated test framework is configured in `package.json` scripts. Current checks are:
- `npm run lint`
- `npm run build`

### Known gaps
- No automated tests for:
  - API route contracts and RLS interactions
  - AI prompt contract/shape tests
  - async job runner correctness and idempotency
  - upload validation and storage policy enforcement in real environments

---

## 12. Known Issues & Limitations

### Gemini quota / 429 errors
If Gemini returns 429s (including confusing “limit: 0” cases), it often indicates project quota/billing is not enabled for the API key’s Google project. The application cannot work around this.

### Rate limiting limitations
- In-memory by default; resets on cold starts / server restarts.
- Durable mode requires Postgres RPC `check_ai_rate_limit` (installed via migrations).

### Schema drift risks
Some routes include compatibility logic (e.g., missing `notes` column). This suggests environments may not be aligned on migrations; ensure migrations are applied consistently.

### Jobs “stuck in queued”
Jobs do not execute unless:
- the runner endpoint is called with the correct runner key, or
- dev auto-run is enabled (`AI_JOBS_AUTO_RUN_IN_DEV=1`)

### Legacy template tasks hidden
Some routes filter out tasks with `template_id` (AI-only view). If your DB has template-based tasks, they may not appear in current UI.

---

## 13. Security Considerations

### Auth mechanisms
- Supabase access token (Bearer header preferred).
- Optional server-side cookie `vf_jwt` set via `/api/auth/session`.

### Authorization
- Primary enforcement via Supabase RLS.
- Secondary explicit checks in some routes (`requireAdmin`, founders-only endpoints).

### API security
- `/api/ai/jobs/run` is protected by a secret header (`x-vf-runner-key`) matching `AI_JOB_RUNNER_KEY`.
  - Treat this endpoint like an internal cron/worker endpoint; do not expose publicly.

### Data protection
- Keep `SUPABASE_SERVICE_ROLE_KEY` server-only.
- Storage policies for `evidence` should be restrictive in production (per-user folder ownership).

### File upload security
- Upload validation is enforced in the API route before storage upload.
- Storage bucket policies must be configured correctly; otherwise uploads or downloads may be overly permissive.

---

## 14. Future Improvements / Roadmap

### Reliability
- Add **contract tests** for AI JSON outputs (MCQs, scoring, plan generation).
- Add **integration tests** for key routes using a seeded Supabase test project.
- Make durable rate limiting the default for non-dev environments; assert RPC existence at startup.

### Async jobs
- Deploy a real scheduled worker (cron) instead of manual runner calls.
- Add exponential backoff/retry policy and dedupe keys per job to avoid redundant queued work.

### Product
- Better support for multiple submissions per questionnaire (schema currently has `UNIQUE(user_id, questionnaire_id)` on `response_sets` in baseline).
- Consultant evidence access UX:
  - currently evidence download endpoint enforces founder ownership; consultants reviewing may need access via role-aware policy and endpoint changes.

### Security hardening
- Tighten storage policies for `evidence/` to per-user folder restrictions.
- Review all admin/consultant routes for consistent role checks (in addition to RLS).

### RAG completion (optional)
Schema includes pgvector and retrieval function; to complete RAG:
- implement document ingestion (chunking + embedding)
- add retrieval to prompts for grounded recommendations and resource linking

---

## 15. Troubleshooting Guide

### 401 Unauthorized from API routes
- Ensure requests include `Authorization: Bearer <access_token>`.
- Verify Supabase env vars are present.
- If relying on cookie, ensure `/api/auth/session` is called to set `vf_jwt`.

### Gemini 429 quota/billing
- Use an API key from a project with Gemini API enabled and billing/quota configured.
- Confirm the model name is valid and accessible for the project.

### Async jobs stuck
- Call `POST /api/ai/jobs/run?max=5` with header `x-vf-runner-key: <AI_JOB_RUNNER_KEY>`.
- In dev, set `AI_JOBS_AUTO_RUN_IN_DEV=1`.

### Evidence upload fails
- Confirm bucket `evidence` exists.
- Confirm storage policies allow authenticated uploads (ideally restricted to user folder).
- Check file type/size against validation rules.

### Evidence download fails (500)
- Ensure `SUPABASE_SERVICE_ROLE_KEY` is configured for the server to create signed URLs reliably.
- Verify the stored `storage_path` matches actual storage object keys.

### “notes column does not exist” behavior
- Apply migrations that add `notes` (or align schema) to remove reliance on fallback logic.

---

## 16. Ownership & Maintenance Notes

### Critical areas to be careful with
- **Supabase RLS** is the primary authorization layer. Any schema or policy change can introduce data leaks or break access.
- **Service role** usage must remain server-only; never leak keys to the browser.
- **AI prompt contracts**: small changes can break JSON parsing or produce unstable `ai_key`s, causing duplicate tasks.

### High-risk components
- `POST /api/questionnaire/submit`:
  - mixes scoring, stage persistence, plan generation, and task persistence
  - can result in partially complete state on failures; UI/ops should expect and handle this
- Async job runner:
  - requires idempotency and careful “don’t overwrite user state” semantics

### Things that can easily break
- Missing migrations / schema drift across environments
- Gemini model name availability changes (keep candidate list healthy)
- Storage policy misconfiguration (evidence uploads/downloads)
- Token handling differences between header-based auth and cookie fallback

---

### Appendix: “Where to start reading code”
- **Product flows**
  - Assessment generate: `app/api/questionnaire/followups/route.ts`
  - Assessment submit: `app/api/questionnaire/submit/route.ts`
  - Tasks list/update: `app/api/checklist/route.ts`, `app/api/checklist/[taskId]/route.ts`
  - Evidence: `app/api/evidence/route.ts`, `app/api/evidence/download/route.ts`
  - Roadmap: `app/api/roadmap/route.ts`, `app/api/roadmap/[taskId]/route.ts`
  - Canvas feedback: `app/api/canvas/ai-feedback/route.ts`
- **Core libraries**
  - Supabase server auth: `lib/supabase-server.ts`
  - Client auth hook: `lib/auth.ts`
  - Gemini wrapper: `lib/gemini.ts`
  - Adaptive MCQs/scoring: `lib/adaptive-assessment.ts`
  - Plan generation/persistence: `lib/ai-checklist-plan.ts`
  - Async jobs: `lib/ai-jobs.ts`, `lib/ai-job-runner.ts`

