import { GoogleGenerativeAI } from '@google/generative-ai';
import { AiError } from '@/lib/ai-errors';

// Keep defaults conservative: models in older families may not support generateContent on v1beta.
const DEFAULT_MODEL_CANDIDATES = ['gemini-2.0-flash', 'gemini-2.5-flash'] as const;

const disabledModels = new Set<string>();

function isModelNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('[404') &&
    (msg.toLowerCase().includes('not found') || msg.toLowerCase().includes('is not found')) &&
    msg.toLowerCase().includes('models/')
  );
}

function isQuotaOrRateLimitError(err: unknown): { retryAfterSec: number | null } | null {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (!msg.includes('[429')) return null;
  const m = msg.match(/retry(?:\s+in)?\s+([0-9]+(\.[0-9]+)?)s/i);
  const retryAfterSec = m ? Math.max(1, Math.ceil(Number(m[1]))) : null;
  return { retryAfterSec };
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

function stripCodeFences(text: string): string {
  return text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

/** Extract JSON object/array from model output (handles extra prose or fences). */
function extractJsonString(raw: string): string {
  const trimmed = stripCodeFences(raw);
  const startObj = trimmed.indexOf('{');
  const startArr = trimmed.indexOf('[');
  let start = -1;
  if (startObj >= 0 && startArr >= 0) start = Math.min(startObj, startArr);
  else if (startObj >= 0) start = startObj;
  else if (startArr >= 0) start = startArr;
  if (start < 0) return trimmed;
  const lastObj = trimmed.lastIndexOf('}');
  const lastArr = trimmed.lastIndexOf(']');
  const end = Math.max(lastObj, lastArr);
  if (end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

export function getGeminiModel(modelName?: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const chosen = (modelName ?? 'gemini-2.0-flash').trim();
  if (!chosen || disabledModels.has(chosen)) return null;
  const client = new GoogleGenerativeAI(apiKey);
  return client.getGenerativeModel({ model: chosen });
}

function jsonCandidates(): string[] {
  const configured = process.env.GEMINI_MODEL?.trim();
  const configuredList = process.env.GEMINI_MODEL_CANDIDATES?.trim();

  const fromList = configuredList
    ? configuredList
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  // If a single GEMINI_MODEL is configured, treat it as highest priority but still
  // fall back to other candidates to avoid total outages during model high-demand events.
  const names = [
    ...(configured ? [configured] : []),
    ...fromList,
    ...DEFAULT_MODEL_CANDIDATES,
  ];

  // De-dupe while preserving order.
  return names.filter((n, i) => names.indexOf(n) === i);
}

async function generateJsonWithGeminiForModel<T>(modelName: string, prompt: string): Promise<T> {
  const model = getGeminiModel(modelName);
  if (!model) {
    throw new AiError('GEMINI_INIT_FAILED', 'Gemini model could not be initialized', 'missing API key or client error');
  }

  const parse = (text: string): T => {
    try {
      const jsonStr = extractJsonString(text);
      return JSON.parse(jsonStr) as T;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      throw new AiError('GEMINI_JSON_PARSE', 'Model output was not valid JSON', msg);
    }
  };

  try {
    const doCall = async () =>
      model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          maxOutputTokens: 8192,
          responseMimeType: 'application/json',
        },
      });

    let result;
    try {
      result = await doCall();
    } catch (e) {
      const rl = isQuotaOrRateLimitError(e);
      if (rl?.retryAfterSec) {
        // Small auto-retry for transient per-minute throttling.
        await sleep(Math.min(15, rl.retryAfterSec) * 1000);
        result = await doCall();
      } else {
        throw e;
      }
    }

    const text = result.response.text();
    return parse(text);
  } catch (first) {
    if (first instanceof AiError) throw first;
    if (isModelNotFoundError(first)) {
      disabledModels.add(modelName);
      throw new AiError(
        'GEMINI_MODEL_NOT_FOUND',
        'Gemini model is not available for generateContent',
        `[${modelName}] ${first instanceof Error ? first.message : String(first)}`
      );
    }
    try {
      const doFallback = async () =>
        model.generateContent({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `${prompt}\n\nOutput a single valid JSON value only. No markdown, no commentary.`,
              },
            ],
          },
        ],
        generationConfig: { maxOutputTokens: 8192 },
      });

      let result;
      try {
        result = await doFallback();
      } catch (e) {
        const rl = isQuotaOrRateLimitError(e);
        if (rl?.retryAfterSec) {
          await sleep(Math.min(15, rl.retryAfterSec) * 1000);
          result = await doFallback();
        } else {
          throw e;
        }
      }

      const text = result.response.text();
      return parse(text);
    } catch (second) {
      if (second instanceof AiError) throw second;
      if (isModelNotFoundError(second)) {
        disabledModels.add(modelName);
        throw new AiError(
          'GEMINI_MODEL_NOT_FOUND',
          'Gemini model is not available for generateContent',
          `[${modelName}] ${second instanceof Error ? second.message : String(second)}`
        );
      }
      const m1 = first instanceof Error ? first.message : String(first);
      const m2 = second instanceof Error ? second.message : String(second);
      throw new AiError(
        'GEMINI_GENERATION_FAILED',
        'Gemini JSON generation failed after retry',
        `[${modelName}] ${m1} | json-fallback: ${m2}`
      );
    }
  }
}

export async function generateJsonWithGemini<T>(prompt: string): Promise<T> {
  if (!process.env.GEMINI_API_KEY) {
    throw new AiError('GEMINI_NOT_CONFIGURED', 'GEMINI_API_KEY is not configured on the server');
  }
  const names = jsonCandidates();
  let lastErr: unknown = null;
  for (const modelName of names) {
    try {
      return await generateJsonWithGeminiForModel<T>(modelName, prompt);
    } catch (e) {
      lastErr = e;
      if (e instanceof AiError && e.code === 'GEMINI_NOT_CONFIGURED') throw e;
      // If a model is not supported, skip to next candidate.
      if (e instanceof AiError && e.code === 'GEMINI_MODEL_NOT_FOUND') continue;
    }
  }
  if (lastErr instanceof AiError) throw lastErr;
  const detail = lastErr instanceof Error ? lastErr.message : String(lastErr);
  throw new AiError('GEMINI_ALL_MODELS_FAILED', 'All Gemini model candidates failed for JSON generation', detail);
}

/** Plain-text / markdown generation (no JSON parse). */
export async function generateTextWithGemini(prompt: string): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw new AiError('GEMINI_NOT_CONFIGURED', 'GEMINI_API_KEY is not configured on the server');
  }
  const names = jsonCandidates();
  let lastErr: unknown = null;
  for (const modelName of names) {
    try {
      const model = getGeminiModel(modelName);
      if (!model) {
        throw new AiError('GEMINI_INIT_FAILED', 'Gemini client initialization failed');
      }
      const doCall = async () => model.generateContent(prompt);
      try {
        const result = await doCall();
        return result.response.text().trim();
      } catch (e) {
        const rl = isQuotaOrRateLimitError(e);
        if (rl?.retryAfterSec) {
          await sleep(Math.min(15, rl.retryAfterSec) * 1000);
          const result = await doCall();
          return result.response.text().trim();
        }
        throw e;
      }
    } catch (e) {
      lastErr = e;
      if (e instanceof AiError && e.code === 'GEMINI_NOT_CONFIGURED') throw e;
      if (isModelNotFoundError(e)) {
        disabledModels.add(modelName);
        continue;
      }
    }
  }
  if (lastErr instanceof AiError) throw lastErr;
  const detail = lastErr instanceof Error ? lastErr.message : String(lastErr);
  throw new AiError('GEMINI_ALL_MODELS_FAILED', 'All Gemini model candidates failed for text generation', detail);
}
