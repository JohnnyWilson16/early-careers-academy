import "server-only";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Env } from "@/lib/config/env";
import type { SignedUpload, StorageDriver, StoredObjectInfo } from "./storage";

/** AWS S3 / Cloudflare R2 / MinIO driver. The bucket must be private (no public ACL or policy). */
export class S3StorageDriver implements StorageDriver {
  private client: S3Client;
  /** Signs browser-facing URLs. Differs from `client` only when S3_PUBLIC_ENDPOINT is set (e.g. Docker networks). */
  private signer: S3Client;
  private bucket: string;

  constructor(config: Env) {
    this.bucket = config.S3_BUCKET!;
    const make = (endpoint: string | undefined) =>
      new S3Client({
        region: config.S3_REGION,
        endpoint,
        forcePathStyle: config.S3_FORCE_PATH_STYLE,
        credentials: { accessKeyId: config.S3_ACCESS_KEY_ID!, secretAccessKey: config.S3_SECRET_ACCESS_KEY! },
        // Browser uploads cannot add SDK checksums, so only send them when an operation requires it.
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED",
      });
    this.client = make(config.S3_ENDPOINT);
    this.signer = config.S3_PUBLIC_ENDPOINT ? make(config.S3_PUBLIC_ENDPOINT) : this.client;
  }

  async createUploadUrl(key: string, contentType: string, sizeBytes: number, ttlSeconds: number): Promise<SignedUpload> {
    const command = new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType, ContentLength: sizeBytes });
    // The presigner signs only `host` by default. Signing these two headers makes storage reject
    // a body with another type or size, so a caller cannot upload more than the size the server checked.
    const url = await getSignedUrl(this.signer, command, { expiresIn: ttlSeconds, signableHeaders: new Set(["content-type", "content-length"]) });
    return {
      url,
      method: "PUT",
      headers: { "Content-Type": contentType },
      expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
    };
  }

  async createDownloadUrl(key: string, fileName: string, ttlSeconds: number): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentDisposition: `attachment; filename="${fileName.replace(/"/g, "")}"`,
    });
    return getSignedUrl(this.signer, command, { expiresIn: ttlSeconds });
  }

  async headObject(key: string): Promise<StoredObjectInfo | null> {
    try {
      const res = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { sizeBytes: res.ContentLength ?? 0, contentType: res.ContentType ?? null };
    } catch (err) {
      const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status === 404) return null;
      throw err;
    }
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
