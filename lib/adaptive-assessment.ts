import type { BusinessStageName } from '@/lib/types';
import { AiError } from '@/lib/ai-errors';
import { generateJsonWithGemini } from '@/lib/gemini';

const STAGES: BusinessStageName[] = ['idea', 'validation', 'early_revenue', 'growth'];

export type AdaptiveMcq = {
  id: string;
  question: string;
  options: { id: string; label: string }[];
};

export type GeneratedQuestionnaire = { questions: AdaptiveMcq[] };

export function normalizeMcqList(raw: unknown, maxQuestions = 8): AdaptiveMcq[] {
  const arr = Array.isArray((raw as { questions?: unknown })?.questions)
    ? (raw as { questions: unknown[] }).questions
    : [];
  const out: AdaptiveMcq[] = [];
  for (let i = 0; i < arr.length; i++) {
    const q = arr[i];
    if (!q || typeof q !== 'object') continue;
    const obj = q as { id?: string; question?: string; options?: { id?: string; label?: string }[] };
    const question = (obj.question ?? '').toString().trim();
    const opts = Array.isArray(obj.options) ? obj.options : [];
    const clean = opts
      .map((o, j) => ({
        id: (o?.id ?? String.fromCharCode(97 + j)).toString().trim() || String.fromCharCode(97 + j),
        label: (o?.label ?? '').toString().trim(),
      }))
      .filter((o) => o.label.length > 0)
      .slice(0, 4);
    if (!question || clean.length < 2) continue;
    while (clean.length < 4) clean.push({ id: `x${clean.length + 1}`, label: 'Not sure yet' });
    const id = (obj.id ?? `q${i + 1}`).toString().trim() || `q${i + 1}`;
    out.push({ id, question, options: clean.slice(0, 4) });
    if (out.length >= maxQuestions) break;
  }
  return out;
}

export function buildAdaptiveQuestionnairePrompt(params: {
  businessContext: string;
  snapshotArchive: string;
}): string {
  return `You are helping beginners who may not know business jargon. Generate a personalized multiple-choice questionnaire about THEIR idea.

Founder's description (their words):
${params.businessContext || '(empty)'}

Extra notes / earlier snapshots (if any):
${params.snapshotArchive || '(none)'}

Rules:
- Generate exactly 6 questions (not more, not less).
- Use very simple words. Short sentences. No MBA terms unless you explain them in plain English in parentheses.
- Each question must have exactly 4 options. Options should be short (a few words).
- Questions should help understand: what problem they care about, who it's for, what they have tried, what they need next, risks, and how ready they feel.
- This is multiple choice only.

Return STRICT JSON only (no markdown), shape:
{
  "questions":[
    {"id":"q1","question":"...","options":[{"id":"a","label":"..."},{"id":"b","label":"..."},{"id":"c","label":"..."},{"id":"d","label":"..."}]}
  ]
}`;
}

export type GeminiScoreResult = {
  score: number;
  stage: BusinessStageName;
  inferred_industry: string | null;
  stage_rationale: string;
};

function coerceStage(s: unknown): BusinessStageName {
  const t = String(s ?? '')
    .toLowerCase()
    .trim();
  if (t.includes('valid')) return 'validation';
  if (t.includes('early') || t.includes('revenue')) return 'early_revenue';
  if (t.includes('growth') || t.includes('scale')) return 'growth';
  if (t.includes('idea')) return 'idea';
  if (STAGES.includes(t as BusinessStageName)) return t as BusinessStageName;
  return 'idea';
}

export function buildScoreFromAnswersPrompt(params: {
  businessContext: string;
  questions: AdaptiveMcq[];
  answers: Record<string, string>;
  snapshotArchive: string;
}): string {
  const qa = params.questions
    .map((q) => {
      const a = params.answers[q.id] ?? '';
      const labels = Object.fromEntries(q.options.map((o) => [o.id, o.label]));
      const picked = labels[a] ?? a;
      return `Q: ${q.question}\nChosen: ${picked}`;
    })
    .join('\n\n');

  return `You estimate a founder's readiness based only on their own words and simple quiz answers.

Business context (their description):
${params.businessContext || '(none)'}

Saved snapshot notes (if any):
${params.snapshotArchive || '(none)'}

Their questionnaire (plain language) and what they picked:
${qa}

Return STRICT JSON only (no markdown):
{
  "score": <integer 0-100>,
  "stage": "idea" | "validation" | "early_revenue" | "growth",
  "inferred_industry": <short string or null>,
  "stage_rationale": <2-4 sentences, plain English, for internal use — honest but kind>
}

Use "idea" for earliest exploration, "validation" for testing demand/problem, "early_revenue" for early paying customers or clear monetization path, "growth" for scaling what already works.`;
}

export async function scoreAssessmentWithGemini(params: {
  businessContext: string;
  questions: AdaptiveMcq[];
  answers: Record<string, string>;
  snapshotArchive: string;
}): Promise<GeminiScoreResult> {
  const prompt = buildScoreFromAnswersPrompt(params);
  let raw: Record<string, unknown>;
  try {
    raw = await generateJsonWithGemini<Record<string, unknown>>(prompt);
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw new AiError('ASSESSMENT_SCORE_FAILED', 'Could not score assessment with AI', e instanceof Error ? e.message : String(e));
  }
  const score = Math.min(100, Math.max(0, Math.round(Number(raw.score) || 0)));
  const stage = coerceStage(raw.stage);
  const inferred =
    raw.inferred_industry == null
      ? null
      : String(raw.inferred_industry).trim().slice(0, 120) || null;
  const rationale = String(raw.stage_rationale ?? '').trim() || 'Estimated from your answers and context.';
  return { score, stage, inferred_industry: inferred, stage_rationale: rationale };
}

export async function generateAdaptiveQuestionnaireJson(
  params: Parameters<typeof buildAdaptiveQuestionnairePrompt>[0]
): Promise<GeneratedQuestionnaire> {
  const prompt = buildAdaptiveQuestionnairePrompt(params);
  try {
    return await generateJsonWithGemini<GeneratedQuestionnaire>(prompt);
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw new AiError(
      'ADAPTIVE_QUESTIONS_FAILED',
      'Could not generate adaptive questions',
      e instanceof Error ? e.message : String(e)
    );
  }
}
