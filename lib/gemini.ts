import { GoogleGenerativeAI } from '@google/generative-ai';

const DEFAULT_MODEL_CANDIDATES = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-flash-latest'] as const;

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
  const client = new GoogleGenerativeAI(apiKey);
  return client.getGenerativeModel({ model: modelName ?? 'gemini-2.0-flash' });
}

function jsonCandidates(): string[] {
  const configured = process.env.GEMINI_MODEL?.trim();
  if (configured) return [configured];
  return [...DEFAULT_MODEL_CANDIDATES];
}

async function generateJsonWithGeminiForModel<T>(modelName: string, prompt: string): Promise<T> {
  const model = getGeminiModel(modelName);
  if (!model) throw new Error('Gemini model init failed');

  const parse = (text: string): T => {
    const jsonStr = extractJsonString(text);
    return JSON.parse(jsonStr) as T;
  };

  try {
    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
      },
    });
    const text = result.response.text();
    return parse(text);
  } catch (first) {
    try {
      const result = await model.generateContent({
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
      const text = result.response.text();
      return parse(text);
    } catch (second) {
      const m1 = first instanceof Error ? first.message : String(first);
      const m2 = second instanceof Error ? second.message : String(second);
      throw new Error(`[${modelName}] ${m1} | json-fallback: ${m2}`);
    }
  }
}

export async function generateJsonWithGemini<T>(prompt: string): Promise<T> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  const names = jsonCandidates();
  let lastErr: Error | null = null;
  for (const modelName of names) {
    try {
      return await generateJsonWithGeminiForModel<T>(modelName, prompt);
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw lastErr ?? new Error('Gemini JSON generation failed');
}

/** Plain-text / markdown generation (no JSON parse). */
export async function generateTextWithGemini(prompt: string): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  const names = jsonCandidates();
  let lastErr: Error | null = null;
  for (const modelName of names) {
    try {
      const model = getGeminiModel(modelName);
      if (!model) continue;
      const result = await model.generateContent(prompt);
      return result.response.text().trim();
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw lastErr ?? new Error('Gemini text generation failed');
}
