"use client";

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly details?: { path: string; message: string }[],
  ) {
    super(message);
  }
}

/** Same-origin JSON fetch for /api/v1. Unwraps `{ data }` and turns error envelopes into ApiClientError. */
export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? "GET",
    headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: "same-origin",
  });
  const json = (await res.json().catch(() => null)) as { data?: T; error?: { message: string; code: string; details?: never } } | null;
  if (!res.ok) {
    const details = json?.error?.details as { path: string; message: string }[] | undefined;
    const msg = details?.length ? `${json?.error?.message} ${details.map((d) => (d.path ? `${d.path}: ${d.message}` : d.message)).join(" ")}` : json?.error?.message;
    throw new ApiClientError(msg ?? "Request failed.", res.status, json?.error?.code ?? "UNKNOWN", details);
  }
  return json?.data as T;
}

/** Uploads a file to a signed URL issued by the server. */
export async function uploadToSignedUrl(upload: { url: string; method: "PUT"; headers: Record<string, string> }, file: File) {
  const res = await fetch(upload.url, { method: upload.method, headers: upload.headers, body: file });
  if (!res.ok) throw new ApiClientError("The file upload failed. Try again.", res.status, "UPLOAD_FAILED");
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong.";
}
