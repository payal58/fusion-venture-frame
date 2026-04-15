/** Format API JSON error payloads for user-visible messages (AI + validation). */

export function formatApiError(
  data: {
    error?: string;
    code?: string;
    detail?: string;
    retry_after_sec?: number;
    assessment_submitted?: boolean;
  } | null,
  fallback: string
): string {
  if (!data || typeof data !== 'object') return fallback;
  const parts: string[] = [];
  if (typeof data.error === 'string' && data.error.trim()) parts.push(data.error.trim());
  else parts.push(fallback);
  if (data.code) parts.push(`(${data.code})`);
  if (data.detail && typeof data.detail === 'string') {
    const d = data.detail.trim();
    if (d) parts.push(d.length > 400 ? `${d.slice(0, 400)}…` : d);
  }
  if (data.retry_after_sec != null && data.retry_after_sec > 0) {
    parts.push(`Try again in about ${data.retry_after_sec} seconds.`);
  }
  if (data.assessment_submitted) {
    parts.push('Your assessment was saved. Open Tasks or use Settings → Startup to sync your checklist when AI is available.');
  }
  return parts.join(' ');
}
