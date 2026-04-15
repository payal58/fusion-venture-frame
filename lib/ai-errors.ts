/** Structured AI / Gemini failures for API responses and logs (never swallow). */

export class AiError extends Error {
  readonly name = 'AiError';

  constructor(
    readonly code: string,
    message: string,
    readonly detail?: string
  ) {
    super(message);
    Object.setPrototypeOf(this, AiError.prototype);
  }

  toJSON() {
    return {
      code: this.code,
      error: this.message,
      ...(this.detail ? { detail: this.detail } : {}),
    };
  }
}

export function isAiError(e: unknown): e is AiError {
  return e instanceof AiError;
}

export function toAiErrorPayload(e: unknown): { code: string; error: string; detail?: string } {
  if (isAiError(e)) return e.toJSON();
  const detail = e instanceof Error ? e.message : String(e);
  return {
    code: 'UNKNOWN',
    error: 'An unexpected error occurred.',
    detail,
  };
}
