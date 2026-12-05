/** Normalizes Next.js searchParams into plain strings (first value wins). */
export function flat(sp: Record<string, string | string[] | undefined>): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(sp)) out[k] = Array.isArray(v) ? v[0] : v;
  return out;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Pagination input from the URL. Invalid cursors are ignored rather than failing the page. */
export function pageParams(sp: Record<string, string | undefined>, limit = 25) {
  return { cursor: sp.cursor && UUID.test(sp.cursor) ? sp.cursor : undefined, limit };
}
