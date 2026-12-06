import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Env } from "@/lib/config/env";
import type { SignedUpload, StorageDriver, StoredObjectInfo } from "./storage";

interface TokenPayload {
  k: string; // object key
  op: "put" | "get";
  exp: number; // epoch seconds
  ct?: string; // content type (put)
  sz?: number; // exact body size in bytes (put)
  fn?: string; // download file name (get)
}

/**
 * Development/test driver. Stores files on local disk and serves them through
 * /api/v1/storage/local with HMAC-signed, short-lived tokens — same contract as S3 presigned URLs.
 * Refused in production by env validation.
 */
export class LocalStorageDriver implements StorageDriver {
  private root: string;
  private secret: string;
  private appUrl: string;

  constructor(config: Env) {
    this.root = path.resolve(config.LOCAL_STORAGE_DIR);
    this.secret = config.STORAGE_SIGNING_SECRET!;
    this.appUrl = config.APP_URL;
  }

  sign(payload: TokenPayload): string {
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const sig = createHmac("sha256", this.secret).update(body).digest("base64url");
    return `${body}.${sig}`;
  }

  verify(token: string, op: "put" | "get"): TokenPayload | null {
    const [body, sig] = token.split(".");
    if (!body || !sig) return null;
    const expected = createHmac("sha256", this.secret).update(body).digest();
    const given = Buffer.from(sig, "base64url");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as TokenPayload;
    if (payload.op !== op || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  }

  filePath(key: string): string {
    const resolved = path.resolve(this.root, key);
    if (!resolved.startsWith(this.root + path.sep)) throw new Error("Invalid storage key");
    return resolved;
  }

  async createUploadUrl(key: string, contentType: string, sizeBytes: number, ttlSeconds: number): Promise<SignedUpload> {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const token = this.sign({ k: key, op: "put", exp, ct: contentType, sz: sizeBytes });
    return {
      url: `${this.appUrl}/api/v1/storage/local?token=${encodeURIComponent(token)}`,
      method: "PUT",
      headers: { "Content-Type": contentType },
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  async createDownloadUrl(key: string, fileName: string, ttlSeconds: number): Promise<string> {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const token = this.sign({ k: key, op: "get", exp, fn: fileName });
    return `${this.appUrl}/api/v1/storage/local?token=${encodeURIComponent(token)}`;
  }

  async headObject(key: string): Promise<StoredObjectInfo | null> {
    try {
      const s = await stat(this.filePath(key));
      return { sizeBytes: s.size, contentType: null };
    } catch {
      return null;
    }
  }

  async deleteObject(key: string): Promise<void> {
    await rm(this.filePath(key), { force: true });
  }

  async write(key: string, data: Buffer) {
    const p = this.filePath(key);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, data);
  }

  async read(key: string): Promise<Buffer> {
    return readFile(this.filePath(key));
  }
}
