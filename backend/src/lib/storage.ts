import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';

/**
 * Depolama soyutlaması. Varsayılan yerel disk; üretimde S3/R2/MinIO sağlayıcısı aynı arayüzle eklenebilir.
 */
export interface StorageProvider {
  put(key: string, data: Buffer, contentType: string): Promise<string>; // public URL döner
}

class LocalStorage implements StorageProvider {
  private root = path.resolve(env.UPLOAD_DIR);

  async put(key: string, data: Buffer): Promise<string> {
    const safeKey = key.replace(/\.\.+/g, '').replace(/^\/+/, '');
    const full = path.join(this.root, safeKey);
    if (!full.startsWith(this.root)) throw new Error('Geçersiz dosya yolu');
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data, { mode: 0o644 });
    return `${env.PUBLIC_URL.replace(/\/$/, '')}/uploads/${safeKey}`;
  }
}

export const storage: StorageProvider = new LocalStorage();

/** Sadece kendi depomuzdaki dosyalara referans verilebilir (harici URL / takip pikseli engeli). */
export const isOwnUpload = (url: string) =>
  url.startsWith(`${env.PUBLIC_URL.replace(/\/$/, '')}/uploads/`) && !url.includes('..');
