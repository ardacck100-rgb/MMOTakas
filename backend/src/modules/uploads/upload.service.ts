import sharp from 'sharp';
import { fileTypeFromBuffer } from 'file-type';
import { nanoid } from 'nanoid';
import { storage } from '../../lib/storage.js';
import { badRequest } from '../../lib/errors.js';
import { env } from '../../config/env.js';

export type UploadKind = 'listing-image' | 'listing-video' | 'avatar' | 'chat' | 'game-asset' | 'evidence';

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic']);
const VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const FILE_MIMES = new Set(['application/pdf', 'application/zip']);

export const MB = 1024 * 1024;

export interface UploadResult {
  url: string;
  thumbUrl?: string;
  width?: number;
  height?: number;
  mime: string;
  size: number;
  name: string;
  type: 'IMAGE' | 'VIDEO' | 'FILE';
}

/**
 * Güvenli dosya yükleme:
 *  1. MIME tipi istemcinin söylediğine değil, dosyanın sihirli baytlarına göre belirlenir.
 *  2. Görseller sharp ile yeniden kodlanır (EXIF/GPS ve olası gömülü payload temizlenir), WebP'ye çevrilir.
 *  3. Dosya adları rastgele üretilir; kullanıcı adı yalnızca görüntüleme amaçlı saklanır.
 */
export async function processUpload(
  kind: UploadKind,
  file: { buffer: Buffer; originalname: string; size: number },
  userId: string,
): Promise<UploadResult> {
  const detected = await fileTypeFromBuffer(file.buffer);
  if (!detected) throw badRequest('Dosya türü tanınamadı');
  const mime = detected.mime;
  const displayName = file.originalname.replace(/[^\w.\- ğüşıöçĞÜŞİÖÇ]/g, '_').slice(0, 120) || 'dosya';
  const dir = `${kind}/${new Date().toISOString().slice(0, 7)}/${userId.slice(-6)}`;
  const id = nanoid(21);

  const allowsVideo = kind === 'listing-video';
  const allowsFile = kind === 'chat' || kind === 'evidence';

  if (IMAGE_MIMES.has(mime) && kind !== 'listing-video') {
    if (file.size > env.MAX_IMAGE_MB * MB) throw badRequest(`Görsel en fazla ${env.MAX_IMAGE_MB} MB olabilir`);
    const maxSide = kind === 'avatar' ? 512 : 1600;
    const base = sharp(file.buffer, { failOn: 'error', limitInputPixels: 40_000_000 }).rotate();
    const main = await base
      .clone()
      .resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    const thumb = await base
      .clone()
      .resize({ width: 400, height: 400, fit: 'cover' })
      .webp({ quality: 70 })
      .toBuffer();
    const url = await storage.put(`${dir}/${id}.webp`, main.data, 'image/webp');
    const thumbUrl = await storage.put(`${dir}/${id}_t.webp`, thumb, 'image/webp');
    return {
      url,
      thumbUrl,
      width: main.info.width,
      height: main.info.height,
      mime: 'image/webp',
      size: main.data.length,
      name: displayName,
      type: 'IMAGE',
    };
  }

  if (VIDEO_MIMES.has(mime) && allowsVideo) {
    if (file.size > env.MAX_VIDEO_MB * MB) throw badRequest(`Video en fazla ${env.MAX_VIDEO_MB} MB olabilir`);
    const url = await storage.put(`${dir}/${id}.${detected.ext}`, file.buffer, mime);
    return { url, mime, size: file.size, name: displayName, type: 'VIDEO' };
  }

  if (FILE_MIMES.has(mime) && allowsFile) {
    if (file.size > env.MAX_FILE_MB * MB) throw badRequest(`Dosya en fazla ${env.MAX_FILE_MB} MB olabilir`);
    const url = await storage.put(`${dir}/${id}.${detected.ext}`, file.buffer, mime);
    return { url, mime, size: file.size, name: displayName, type: 'FILE' };
  }

  throw badRequest('Bu dosya türüne izin verilmiyor');
}
