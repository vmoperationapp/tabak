import { t } from './i18n';
import { db } from './db';
import { newId } from './ids';
import type { Photo } from './types';

export const MAX_EDGE = 1024;
export const JPEG_QUALITY = 0.78;

export class PhotoError extends Error {}

export const photoBlob = (p: Pick<Photo, 'data' | 'mime'>) => new Blob([p.data], { type: p.mime });

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new PhotoError(t('Bu görsel açılamadı. JPEG veya PNG biçiminde bir fotoğraf deneyin.')));
    };
    img.src = url;
  });
}

export function fitWithin(w: number, h: number, maxEdge = MAX_EDGE): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/**
 * Fotoğrafı cihazda küçültür ve JPEG'e çevirir. Tarayıcı EXIF yönünü <img> çözümlerken
 * uyguladığı için dikey çekilen fotoğraflar doğru yönde kalır. Konum gibi EXIF verileri
 * yeniden kodlamada atılır.
 */
export async function resizePhoto(file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  if (file.size > 40 * 1024 * 1024) throw new PhotoError(t('Fotoğraf çok büyük (40 MB üstü).'));
  const img = await loadImage(file);
  const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PhotoError(t('Fotoğraf işlenemedi.'));
  ctx.drawImage(img, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', JPEG_QUALITY));
  if (!blob) throw new PhotoError(t('Fotoğraf sıkıştırılamadı.'));
  return { blob, width, height };
}

export async function storePhoto(file: Blob): Promise<Photo> {
  const { blob, width, height } = await resizePhoto(file);
  const photo: Photo = { id: newId(), data: await blob.arrayBuffer(), mime: 'image/jpeg', width, height, createdAt: Date.now() };
  await db.photos.add(photo);
  return photo;
}
