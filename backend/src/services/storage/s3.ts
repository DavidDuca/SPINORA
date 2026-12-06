import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import crypto from 'crypto';
import type { StorageProvider, StoredFile } from './index';

export interface S3Config { bucket: string; region?: string; endpoint?: string; accessKeyId: string; secretAccessKey: string; forcePathStyle?: boolean; prefix?: string }
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MIME = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));
export const KEY_RE = /^[a-z0-9-]+\/[a-f0-9-]{36}\.(jpg|png|webp)$/;

/** S3-compatible private object storage (AWS S3, Cloudflare R2, Backblaze B2, MinIO...). Objects are private; they are only
 *  ever served back through the authenticated API. The client can be injected for testing. */
export class S3Storage implements StorageProvider {
  private client: Pick<S3Client, 'send'>;
  constructor(private cfg: S3Config, client?: Pick<S3Client, 'send'>) {
    if (!cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey) throw new Error('FILE_STORAGE_CONFIG for s3 needs bucket, accessKeyId and secretAccessKey');
    this.client = client ?? new S3Client({ region: cfg.region ?? 'auto', endpoint: cfg.endpoint, forcePathStyle: cfg.forcePathStyle, credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } });
  }
  private objectKey = (key: string) => (this.cfg.prefix ? `${this.cfg.prefix.replace(/\/+$/, '')}/${key}` : key);
  async put(prefix: string, data: Buffer, mime: string) {
    const key = `${prefix}/${crypto.randomUUID()}.${EXT[mime]}`;
    await this.client.send(new PutObjectCommand({ Bucket: this.cfg.bucket, Key: this.objectKey(key), Body: data, ContentType: mime, CacheControl: 'private, no-store' }));
    return key;
  }
  async get(key: string): Promise<StoredFile | null> {
    if (!KEY_RE.test(key)) return null;
    try {
      const r: any = await this.client.send(new GetObjectCommand({ Bucket: this.cfg.bucket, Key: this.objectKey(key) }));
      const chunks: Buffer[] = []; for await (const c of r.Body) chunks.push(Buffer.from(c));
      return { data: Buffer.concat(chunks), mime: MIME[key.split('.').pop()!] };
    } catch { return null; }
  }
}
