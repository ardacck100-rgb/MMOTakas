import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth, me } from '../../middleware/auth.js';
import { uploadLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../lib/validate.js';
import { badRequest } from '../../lib/errors.js';
import { env } from '../../config/env.js';
import { MB, processUpload, type UploadKind } from './upload.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Math.max(env.MAX_IMAGE_MB, env.MAX_VIDEO_MB, env.MAX_FILE_MB) * MB, files: 1, fields: 5 },
});

export const uploadRouter = Router();

uploadRouter.post(
  '/:kind',
  requireAuth,
  uploadLimiter,
  validate({
    params: z.object({ kind: z.enum(['listing-image', 'listing-video', 'avatar', 'chat', 'evidence']) }),
  }),
  upload.single('file'),
  async (req, res) => {
    if (!req.file) throw badRequest('Dosya bulunamadı ("file" alanı)');
    const result = await processUpload(req.valid!.params.kind as UploadKind, req.file, me(req).id);
    res.status(201).json(result);
  },
);
