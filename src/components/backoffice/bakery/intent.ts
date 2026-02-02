export type BakeryReadIntent = {
  type: 'read_document';
  fileNameQuery: string;
  wantsSummary: boolean;
};

// Extract a likely file name from free-form user text.
// We intentionally keep it heuristic and conservative to avoid false positives.
export function parseBakeryReadIntent(text: string): BakeryReadIntent | null {
  const raw = (text || '').trim();
  if (!raw) return null;

  const lower = raw.toLowerCase();

  const wantsContent =
    /(traga|trazer|mostre|mostrar|abra|abrir|conteu?do|inteiro|completo)/i.test(raw);
  const wantsSummary = /(resum|sumar|summary)/i.test(raw);

  // Common patterns from users: "card18_Urubatan", "card18_Urubatan.pdf", "Procure ...: card18_Urubatan"
  // Accept: letters, numbers, underscore, dash, dot.
  const explicitTokenMatch = raw.match(/\b([a-zA-Z0-9][a-zA-Z0-9._-]{2,})\b/);
  const candidateFromExplicit = explicitTokenMatch?.[1] ?? null;

  // If the user didn't express "bring/open/read" intent, do not assume it's a read request.
  if (!wantsContent && !wantsSummary) return null;

  // Prefer a candidate that looks like a file name or a unique document token.
  const maybeFile =
    raw.match(/\b([a-zA-Z0-9][a-zA-Z0-9._-]{2,}\.(pdf|docx|pptx|xlsx|txt|md))\b/i)?.[1] ||
    candidateFromExplicit;

  if (!maybeFile) return null;

  // Guard against super generic tokens that show up in normal sentences.
  const tooGeneric = ['documento', 'doc', 'docs', 'pdf', 'md', 'projeto', 'natura'];
  if (tooGeneric.includes(maybeFile.toLowerCase())) return null;

  // Strip trailing punctuation
  const fileNameQuery = maybeFile.replace(/[\]\[(){}<>,;:!?"']+$/g, '');

  return {
    type: 'read_document',
    fileNameQuery,
    wantsSummary: wantsSummary || /resumido/i.test(lower),
  };
}

export function normalizeFileToken(token: string): string {
  return (token || '')
    .trim()
    .toLowerCase()
    .replace(/\.(pdf|docx|pptx|xlsx|txt|md)$/i, '');
}
