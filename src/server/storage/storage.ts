import "server-only";
import { env } from "@/lib/config/env";
import { LocalStorageDriver } from "./local-driver";
import { S3StorageDriver } from "./s3-driver";

export interface SignedUpload {
  url: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresAt: string;
}

export interface StoredObjectInfo {
  sizeBytes: number;
  contentType: string | null;
}

/** Private object storage port. Implementations must never return a permanent public URL. */
export interface StorageDriver {
  /** The signed URL accepts only a body of exactly `sizeBytes` with this content type. */
  createUploadUrl(key: string, contentType: string, sizeBytes: number, ttlSeconds: number): Promise<SignedUpload>;
  createDownloadUrl(key: string, fileName: string, ttlSeconds: number): Promise<string>;
  headObject(key: string): Promise<StoredObjectInfo | null>;
  deleteObject(key: string): Promise<void>;
}

let driver: StorageDriver | undefined;

export function getStorage(): StorageDriver {
  if (driver) return driver;
  const config = env();
  driver = config.STORAGE_DRIVER === "s3" ? new S3StorageDriver(config) : new LocalStorageDriver(config);
  return driver;
}

export function storageTtl(): number {
  return env().SIGNED_URL_TTL_SECONDS;
}

export function maxUploadBytes(): number {
  return Math.floor(env().MAX_UPLOAD_MB * 1024 * 1024);
}
