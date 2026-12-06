import { env } from "@/lib/config/env";
import { getStorage, maxUploadBytes } from "@/server/storage/storage";
import { LocalStorageDriver } from "@/server/storage/local-driver";

/** Local development stand-in for S3 presigned URLs. Disabled unless STORAGE_DRIVER=local. */
function localDriver(): LocalStorageDriver | null {
  if (env().STORAGE_DRIVER !== "local") return null;
  const d = getStorage();
  return d instanceof LocalStorageDriver ? d : null;
}

function deny(status: number, message: string) {
  return Response.json({ error: { code: status === 404 ? "NOT_FOUND" : "FORBIDDEN", message } }, { status });
}

export async function PUT(req: Request) {
  const driver = localDriver();
  if (!driver) return deny(404, "Not found.");
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const payload = driver.verify(token, "put");
  if (!payload) return deny(403, "Upload link is invalid or expired.");
  if (req.headers.get("content-type") !== payload.ct) return deny(403, "Content type does not match the upload link.");
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length > maxUploadBytes()) return deny(403, "File is too large.");
  if (payload.sz !== undefined && buf.length !== payload.sz) return deny(403, "File size does not match the upload link.");
  await driver.write(payload.k, buf);
  return new Response(null, { status: 200 });
}

export async function GET(req: Request) {
  const driver = localDriver();
  if (!driver) return deny(404, "Not found.");
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const payload = driver.verify(token, "get");
  if (!payload) return deny(403, "Download link is invalid or expired.");
  try {
    const data = await driver.read(payload.k);
    const name = (payload.fn ?? "file").replace(/"/g, "");
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return deny(404, "File not found.");
  }
}
