import { GoogleGenerativeAI } from '@google/generative-ai';

type ListedModel = {
  name?: string; // e.g. "models/gemini-1.5-flash"
  supportedGenerationMethods?: string[]; // e.g. ["generateContent", ...]
};

let cachedGenerateContentModel: string | null = null;

async function listModels(): Promise<ListedModel[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return [];
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) return [];
  const data = (await res.json().catch(() => null)) as { models?: ListedModel[] } | null;
  return Array.isArray(data?.models) ? data.models : [];
}

async function pickGenerateContentModel(): Promise<string | null> {
  if (cachedGenerateContentModel) return cachedGenerateContentModel;
  const configured = process.env.GEMINI_MODEL?.trim();
  if (configured) {
    cachedGenerateContentModel = configured;
    return configured;
  }
  const models = await listModels();
  const best =
    models.find((m) => (m.supportedGenerationMethods ?? []).includes('generateContent') && (m.name ?? '').includes('gemini-2')) ??
    models.find((m) => (m.supportedGenerationMethods ?? []).includes('generateContent') && (m.name ?? '').includes('gemini')) ??
    null;
  const picked = best?.name?.replace(/^models\//, '') ?? null;
  cachedGenerateContentModel = picked;
  return picked;
}

export function getGeminiModel(modelName?: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const client = new GoogleGenerativeAI(apiKey);
  return client.getGenerativeModel({ model: modelName ?? 'gemini-2.0-flash' });
}

export async function generateJsonWithGemini<T>(prompt: string): Promise<T> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  const modelName = (await pickGenerateContentModel()) ?? process.env.GEMINI_MODEL ?? 'gemini-2.0-flash';
  try {
    const model = getGeminiModel(modelName);
    if (!model) throw new Error('Gemini model init failed');
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const normalized = text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(normalized) as T;
  } catch (err) {
    const available = await listModels();
    const supported = available
      .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
      .map((m) => m.name)
      .filter(Boolean)
      .slice(0, 50);
    const hint = supported.length ? `Supported models (generateContent): ${supported.join(', ')}` : 'Could not list supported models.';
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`[${modelName}] ${msg}. ${hint}`);
  }
}

/** Plain-text / markdown generation (no JSON parse). */
export async function generateTextWithGemini(prompt: string): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  const modelName = (await pickGenerateContentModel()) ?? process.env.GEMINI_MODEL ?? 'gemini-2.0-flash';
  try {
    const model = getGeminiModel(modelName);
    if (!model) throw new Error('Gemini model init failed');
    const result = await model.generateContent(prompt);
    return result.response.text().trim();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`[${modelName}] ${msg}`);
  }
}
