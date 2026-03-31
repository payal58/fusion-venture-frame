# VentureFrame

Startup readiness platform: questionnaire, stage detection, checklist, roadmap, and consultant review.

## Tech stack

- **Frontend:** Next.js 14 (App Router), Tailwind CSS, Framer Motion
- **Backend:** Next.js API routes
- **Database:** Supabase (PostgreSQL)
- **Auth:** Supabase Auth
- **Storage:** Supabase Storage (evidence uploads)

## Setup

1. **Environment**

   Copy `.env.local` and set:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`

2. **Database**

   - In Supabase SQL Editor, run `database/schema.sql`.
   - Then run `database/seed.sql` to load questionnaire, questions, checklist templates, and roadmap templates.

3. **Storage**

   Create a Supabase Storage bucket named **evidence** and configure access. See `database/STORAGE_SETUP.md`.

4. **Roles**

   New signups get role `founder` (via trigger). To create consultants or admins, update `profiles.role` in Supabase (e.g. to `consultant` or `admin`). Assign consultants to founders via `consultant_assignments`.

## Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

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

## Scoring

Rule-based stages from total questionnaire score (0–100):

- **Idea:** 0–20  
- **Validation:** 21–40  
- **Early Revenue:** 41–60  
- **Growth:** 61–80  

On submit, the app calculates score, sets stage, and generates checklist and roadmap from templates for that stage.
