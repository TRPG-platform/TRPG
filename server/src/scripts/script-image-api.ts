import { ApiError } from '../errors.js';
import { Router, raw } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Checks file signatures and basic structure; not a full image decoder. */
export function scriptImageType(bytes: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (bytes.length >= 45 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) &&
    bytes.toString('ascii', 12, 16) === 'IHDR' && bytes.readUInt32BE(16) > 0 && bytes.readUInt32BE(20) > 0 &&
    bytes.toString('ascii', bytes.length - 8, bytes.length - 4) === 'IEND') return 'png';
  if (bytes.length >= 12 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 &&
    bytes[bytes.length - 2] === 255 && bytes[bytes.length - 1] === 217) return 'jpg';
  if (bytes.length >= 20 && bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP' && bytes.readUInt32LE(4) + 8 === bytes.length &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16))) return 'webp';
  return null;
}

export function scriptImageRouter(root: string, ownerId: string, readOnly = false) {
  const router = Router();
  if (readOnly) router.use((req, _res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next(new ApiError(404, 'not-found', 'Image not found')); return;
    }
    next();
  });
  const directory = join(root, createHash('sha256').update(ownerId).digest('hex'));
  router.post('/:kind', raw({ type: 'application/octet-stream', limit: '5mb', inflate: false }), async (req, res) => {
    const kind = req.params.kind;
    if (kind !== 'cover' && kind !== 'entry') {
      throw new ApiError(400, 'validation', 'Unknown image category');
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      throw new ApiError(400, 'validation', 'Expected image bytes');
    }
    if (req.body.length > (kind === 'cover' ? 5 : 2) * 1024 * 1024) {
      throw new ApiError(413, 'image-too-large', 'Image exceeds size limit');
    }
    const extension = scriptImageType(req.body);
    if (!extension || (kind === 'cover' && extension === 'webp')) {
      throw new ApiError(415, 'unsupported-image', 'Unsupported or invalid image');
    }
    await mkdir(directory, { recursive: true });
    const filename = `${randomUUID()}.${extension}`;
    await writeFile(join(directory, filename), req.body, { flag: 'wx' });
    res.status(201).json({ url: `/api/v1/scripts/images/${filename}` });
  });
  router.get('/:filename', async (req, res) => {
    const filename = String(req.params.filename);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/.test(filename)) {
      throw new ApiError(404, 'not-found', 'Image not found');
    }
    try {
      const bytes = await readFile(join(directory, filename));
      res.set('X-Content-Type-Options', 'nosniff');
      res.set('Cache-Control', 'private, max-age=3600');
      res.type(filename.endsWith('.png') ? 'image/png' : filename.endsWith('.jpg') ? 'image/jpeg' : 'image/webp').send(bytes);
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        throw new ApiError(404, 'not-found', 'Image not found');
      }
      throw error;
    }
  });
  return router;
}
