// One submission/retry group, not a customer, browser or device identifier.
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isRequestReference(value: unknown): value is string {
  return typeof value === 'string' && uuidV4.test(value);
}

export function createRequestReference(): string | undefined {
  try {
    const reference = crypto.randomUUID();
    return isRequestReference(reference) ? reference : undefined;
  } catch {
    // Optional receipt metadata must not block an otherwise valid inquiry.
    return undefined;
  }
}
