/** Server-side upload limits for evidence and questionnaire intake. */

export const EVIDENCE_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

/** Allowed evidence MIME types (browser may send empty type — fall back to extension in route). */
export const EVIDENCE_ALLOWED_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export const INTAKE_MAX_BYTES = 15 * 1024 * 1024; // 15 MB for PDFs

export const INTAKE_ALLOWED_EXT = new Set(['pdf', 'txt', 'md', 'markdown', 'json', 'csv']);

export function extFromFileName(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

export function validateEvidenceUpload(file: File): { ok: true } | { ok: false; error: string } {
  if (file.size <= 0) return { ok: false, error: 'File is empty.' };
  if (file.size > EVIDENCE_MAX_BYTES) {
    return { ok: false, error: `File too large (max ${Math.round(EVIDENCE_MAX_BYTES / (1024 * 1024))} MB).` };
  }
  const ext = extFromFileName(file.name);
  const allowedExt = new Set(['pdf', 'png', 'jpg', 'jpeg', 'doc', 'docx']);
  if (!allowedExt.has(ext)) {
    return { ok: false, error: 'Unsupported file extension for evidence. Use PDF, PNG, JPG, DOC, or DOCX.' };
  }
  const mime = (file.type ?? '').toLowerCase();
  const mimeOk =
    !mime ||
    mime === 'application/octet-stream' ||
    EVIDENCE_ALLOWED_MIME.has(mime) ||
    mime === 'image/pjpeg';
  if (!mimeOk) {
    return { ok: false, error: 'Unsupported file type for evidence. Use PDF, PNG, JPG, DOC, or DOCX.' };
  }
  return { ok: true };
}

export function validateIntakeAttachment(file: File): { ok: true } | { ok: false; error: string } {
  if (file.size <= 0) return { ok: false, error: 'File is empty.' };
  if (file.size > INTAKE_MAX_BYTES) {
    return { ok: false, error: `File too large (max ${Math.round(INTAKE_MAX_BYTES / (1024 * 1024))} MB).` };
  }
  const ext = extFromFileName(file.name);
  if (!INTAKE_ALLOWED_EXT.has(ext)) {
    return { ok: false, error: 'Unsupported file type. Upload PDF or a text-based file (txt, md, json, csv).' };
  }
  return { ok: true };
}
