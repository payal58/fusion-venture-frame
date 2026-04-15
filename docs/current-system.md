## VentureFrame (current system overview)

### What it does (today)

VentureFrame is a **founder portal** that takes a founder’s idea/context (typed text + optional upload) and produces:

- **An adaptive AI assessment** (personalized multiple-choice follow-ups)
- A **business stage + score** (rule-based when classic questionnaire responses exist; otherwise AI-scored)
- An AI-generated **checklist** (tasks that can be submitted and reviewed with evidence uploads)
- An AI-generated **roadmap** (milestones founders can mark complete)
- A **Business Model Canvas** editor with AI feedback
- A short **AI guidance** blurb on the dashboard

Auth, data storage, and file storage are handled by **Supabase**.

### Primary user roles

- **Founder**: completes assessment, works through tasks/roadmap, uploads evidence, uses canvas + guidance
- **Consultant**: reviews founder task submissions (approve/reject + feedback), sees assigned founders
- **Admin**: manages questionnaire content and can access admin-only evidence download endpoints

### Main founder flow (happy path)

1. **Login** (Supabase Auth)
2. **Assessment**
   - Draft context autosaves into `response_sets`
   - Optional file upload is parsed server-side and snapshot-saved
   - AI generates follow-up MCQs and stores them on the response set
3. **Submit assessment**
   - Score/stage computed and stored in `business_stage`
   - Pending AI tasks pruned
   - AI generates and persists checklist + roadmap tasks
4. **Execute**
   - Founder works through checklist tasks; uploads evidence to Supabase Storage and gets review feedback
   - Founder marks roadmap items complete
5. **Improve context**
   - “My Notebook” (context history) snapshots can be edited/versioned
   - Founder can re-run AI checklist/roadmap sync from startup settings

### Key routes (app)

- Founder
  - `GET /dashboard`
  - `GET /questionnaire/assessment`
  - `GET /tasks`
  - `GET /roadmap`
  - `GET /canvas`
  - `GET /resources`
- Settings
  - `GET /settings/startup` (startup profile + checklist sync)

### Key APIs (selected)

- **Assessment**
  - `POST /api/questionnaire/intake`
  - `POST /api/questionnaire/followups`
  - `POST /api/questionnaire/submit`
- **Stage / tasks / roadmap**
  - `GET /api/stage`
  - `GET/PATCH /api/checklist` and `PATCH /api/checklist/[taskId]`
  - `GET/PATCH /api/roadmap` and `PATCH /api/roadmap/[taskId]`
- **Evidence**
  - `POST /api/evidence`
  - `GET /api/evidence/download?id=...`
- **AI features**
  - `GET /api/founder/guidance`
  - `POST /api/founder/checklist-sync`
  - `POST /api/canvas/ai-feedback`

### Data model (where it lives)

Source-of-truth schema is in:

- `database/schema.sql`

Core tables used by the app include:

- `profiles` (role)
- `questionnaires`, `questions`
- `response_sets`, `responses`
- `response_set_context_history` (“My Notebook”)
- `business_stage`
- `user_checklist_tasks`, `task_evidence`, `submission_reviews`
- `user_roadmap_tasks`
- `business_model_canvases`
- `resources`

### AI subsystem (how it works)

- Provider: **Gemini** (`@google/generative-ai`)
- Shared helpers:
  - `lib/gemini.ts` for text + JSON generation
  - `lib/api-ai-route.ts` and `lib/ai-errors.ts` for consistent error payloads and rate limiting

