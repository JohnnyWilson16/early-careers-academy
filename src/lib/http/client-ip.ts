/**
 * Reads the client IP from the header that the platform's edge proxy sets.
 *
 * - `x-forwarded-for` (default): the first entry. Use it only when the proxy in front of the app
 *   replaces the header (the Cloudflare Worker and the reference reverse proxy do this).
 * - Any other header, for example `true-client-ip` on Render: the edge overwrites it, so the
 *   whole value is the client IP. A client cannot spoof it.
 */
export function clientIpFromHeaders(h: Headers, headerName: string): string | null {
  const name = headerName.toLowerCase();
  const raw = h.get(name);
  if (!raw) return null;
  const value = name === "x-forwarded-for" ? raw.split(",")[0] : raw;
  return value?.trim() || null;
}
