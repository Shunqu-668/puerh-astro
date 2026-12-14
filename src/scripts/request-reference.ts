// One submission/retry group, not a customer, browser or device identifier.
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isRequestReference(value: unknown): value is string {
  return typeof value === 'string' && uuidV4.test(value);
}

function createRequestReference(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Older secure browsers can still produce a version-4 reference.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export type InquiryAttempt = { fingerprint: string; reference: string };

// Local to the form. Only an unresolved random reference may survive a reload in this tab.
export async function attemptFor(body: FormData, previous?: InquiryAttempt): Promise<InquiryAttempt> {
  const entries: [string, string][] = [];
  const metadata = new Set(['startedAt','elapsedMs','Article','Article channel','Material','Request entry']);
  body.forEach((value, key) => { if (typeof value === 'string' && !metadata.has(key)) entries.push([key, value]); });
  const bytes = new TextEncoder().encode(JSON.stringify(entries));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const fingerprint = Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
  if (previous?.fingerprint === fingerprint) return previous;
  const reference = createRequestReference();
  if (!isRequestReference(reference)) throw new Error('Could not create request reference');
  return { fingerprint, reference };
}
