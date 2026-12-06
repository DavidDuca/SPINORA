import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { env } from '../../config/env';
import { S3Storage } from './s3';

export interface StoredFile { data: Buffer; mime: string }
export interface StorageProvider {
  put(prefix: string, data: Buffer, mime: string): Promise<string>; // returns private key
  get(key: string): Promise<StoredFile | null>;
}
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MIME = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));

class LocalStorage implements StorageProvider {
  private dir: string;
  constructor(cfg: { dir?: string }) { this.dir = path.resolve(cfg.dir ?? './storage'); }
  async put(prefix: string, data: Buffer, mime: string) {
    const key = `${prefix}/${crypto.randomUUID()}.${EXT[mime]}`;
    const full = path.join(this.dir, key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, data, { mode: 0o600 });
    return key;
  }
  async get(key: string) {
    if (!/^[a-z0-9-]+\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(key)) return null; // blocks path traversal
    try { return { data: await fs.readFile(path.join(this.dir, key)), mime: MIME[key.split('.').pop()!] }; } catch { return null; }
  }
}

let provider: StorageProvider | null = null;
/** Test hook: swap the provider. */
export const setStorage = (p: StorageProvider | null) => { provider = p; };
export function getStorage(): StorageProvider {
  if (provider) return provider;
  const cfg = JSON.parse(env.FILE_STORAGE_CONFIG || '{}');
  switch (env.FILE_STORAGE_PROVIDER) {
    case 'local': provider = new LocalStorage(cfg); break;
    case 's3': provider = new S3Storage(cfg); break;
    default: throw new Error(`Unsupported FILE_STORAGE_PROVIDER "${env.FILE_STORAGE_PROVIDER}". Supported providers: local, s3.`);
  }
  return provider;
}

/** Detects real image type from magic bytes (never trust client mime/extension). */
export function sniffImage(b: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}
