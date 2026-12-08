import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only JPG, PNG, and WebP images are allowed'));
      return;
    }
    cb(null, true);
  },
});

function detectImageExtension(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');

export async function persistUploadedImage(file: Express.Multer.File): Promise<{
  url: string;
  provider: 'cloudinary' | 'local';
}> {
  const ext = detectImageExtension(file.buffer);
  if (!ext) {
    throw new AppError(400, 'CORRUPT_IMAGE', 'File magic bytes do not match JPG, PNG, or WebP');
  }

  if (env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret) {
    const timestamp = Math.floor(Date.now() / 1000);
    const sigBase = `folder=trak-demo&timestamp=${timestamp}${env.cloudinaryApiSecret}`;
    const signature = crypto.createHash('sha1').update(sigBase).digest('hex');

    const form = new FormData();
    form.append('file', `data:${file.mimetype};base64,${file.buffer.toString('base64')}`);
    form.append('api_key', env.cloudinaryApiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', 'trak-demo');
    form.append('signature', signature);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudinaryCloudName)}/image/upload`,
      { method: 'POST', body: form }
    );
    if (res.ok) {
      const data = (await res.json()) as { secure_url: string };
      return { url: data.secure_url, provider: 'cloudinary' };
    }
  }

  await fs.mkdir(UPLOADS_ROOT, { recursive: true });
  const filename = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(UPLOADS_ROOT, filename);
  if (!targetPath.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new AppError(400, 'INVALID_PATH', 'Invalid upload destination');
  }
  await fs.writeFile(targetPath, file.buffer);
  return { url: `/uploads/${filename}`, provider: 'local' };
}
