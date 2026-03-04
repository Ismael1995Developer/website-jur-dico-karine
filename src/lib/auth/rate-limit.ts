const RATE_LIMIT_STORE = new Map<string, number[]>();

function now() {
  return Date.now();
}

export function isRateLimited(
  key: string,
  options: {
    windowMs: number;
    maxRequests: number;
  },
): boolean {
  const timestamp = now();
  const values = RATE_LIMIT_STORE.get(key) || [];
  const recent = values.filter((item) => timestamp - item < options.windowMs);
  recent.push(timestamp);
  RATE_LIMIT_STORE.set(key, recent);
  return recent.length > options.maxRequests;
}

export function buildAuthRateLimitKey(input: {
  scope: string;
  ip?: string | null;
  identifier?: string | null;
}) {
  const normalizedIp = (input.ip || "unknown").trim();
  const normalizedIdentifier = (input.identifier || "anonymous")
    .trim()
    .toLowerCase();

  return `${input.scope}:${normalizedIp}:${normalizedIdentifier}`;
}
