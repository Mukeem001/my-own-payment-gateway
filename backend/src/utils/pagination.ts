export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 50;
export const MAX_PAGE_OFFSET = 100_000;

export type PaginationParams =
  | { requested: false }
  | { requested: true; limit: number; offset: number }
  | { error: string };

function parseInteger(value: unknown, fallback: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function parsePaginationParams(limitValue: unknown, offsetValue: unknown): PaginationParams {
  if (limitValue === undefined && offsetValue === undefined) return { requested: false };

  const limit = parseInteger(limitValue, DEFAULT_PAGE_SIZE);
  if (limit === null || limit < 1 || limit > MAX_PAGE_SIZE) {
    return { error: `limit must be an integer between 1 and ${MAX_PAGE_SIZE}.` };
  }

  const offset = parseInteger(offsetValue, 0);
  if (offset === null || offset > MAX_PAGE_OFFSET) {
    return { error: `offset must be an integer between 0 and ${MAX_PAGE_OFFSET}.` };
  }

  return { requested: true, limit, offset };
}
