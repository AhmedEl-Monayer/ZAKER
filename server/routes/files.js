import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { CLOUD_MODE } from '../config.js';
import { get, readAsset } from '../db.js';
import { requireAuth } from '../auth.js';
import { summaryAccess } from '../access.js';
import { httpError } from '../util.js';
import { uploadPath } from '../uploads.js';

const router = express.Router();
router.use(requireAuth);

function disposition(inline, displayName, fallback) {
  return `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(displayName || fallback || 'file')}`;
}

// دعم نطاقات البايتات ضروري لتشغيل الفيديو/الصوت والتنقل داخلها في الوضع السحابي.
function sendBuffer(req, res, key, displayName, inline, cache = 'private, max-age=300') {
  const asset = readAsset(path.basename(key));
  if (!asset) throw httpError(404, 'الملف غير موجود على الخادم');
  const buffer = Buffer.from(asset.data, 'base64');
  res.setHeader('Cache-Control', cache);
  res.setHeader('Content-Type', asset.mime || 'application/octet-stream');
  res.setHeader('Content-Disposition', disposition(inline, displayName, key));
  res.setHeader('Accept-Ranges', 'bytes');

  const header = req.headers.range;
  if (!header) return res.send(buffer);

  const match = /^bytes=(\d*)-(\d*)$/i.exec(String(header).trim());
  const unsatisfiable = () => {
    res.setHeader('Content-Range', `bytes */${buffer.length}`);
    return res.status(416).end();
  };
  if (!match || (!match[1] && !match[2])) return unsatisfiable();

  let start;
  let end;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isInteger(suffix) || suffix <= 0) return unsatisfiable();
    start = Math.max(0, buffer.length - suffix);
    end = buffer.length - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : buffer.length - 1;
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start > end || start >= buffer.length) return unsatisfiable();
  end = Math.min(end, buffer.length - 1);

  res.status(206);
  res.setHeader('Content-Range', `bytes ${start}-${end}/${buffer.length}`);
  res.setHeader('Content-Length', end - start + 1);
  return res.end(buffer.subarray(start, end + 1));
}

function send(req, res, kind, filename, originalName, { inline = false, cache = 'private, max-age=300' } = {}) {
  if (!filename) throw httpError(404, 'الملف غير موجود');
  if (CLOUD_MODE) return sendBuffer(req, res, filename, originalName, inline, cache);
  const filePath = uploadPath(kind, filename);
  if (!fs.existsSync(filePath)) throw httpError(404, 'الملف غير موجود على الخادم');
  res.setHeader('Cache-Control', cache);
  if (inline) {
    res.setHeader('Content-Disposition', disposition(true, originalName, filename));
    return res.sendFile(filePath);
  }
  return res.download(filePath, originalName || filename);
}

router.get('/avatar/:name', (req, res, next) => {
  try {
    const name = path.basename(req.params.name);
    if (!/^[A-Za-z0-9._-]+$/.test(name)) throw httpError(400, 'اسم الملف غير صالح');
    if (CLOUD_MODE) {
      const asset = readAsset(name);
      if (!asset) throw httpError(404, 'الصورة غير موجودة');
      res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
      res.setHeader('Content-Type', asset.mime || 'image/jpeg');
      return res.send(Buffer.from(asset.data, 'base64'));
    }
    const filePath = uploadPath('avatar', name);
    if (!fs.existsSync(filePath)) throw httpError(404, 'الصورة غير موجودة');
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
});

router.get('/course/:id', (req, res, next) => {
  try {
    const course = get('SELECT image FROM courses WHERE id = ?', Number(req.params.id));
    if (!course) throw httpError(404, 'المادة غير موجودة');
    const inline = req.query.download !== '1';
    const cache = req.query.v
      ? 'private, max-age=31536000, immutable'
      : 'private, max-age=300';
    send(req, res, 'course', course.image, `course-${course.id}`, { inline, cache });
  } catch (error) {
    next(error);
  }
});

router.get('/summary/:id', (req, res, next) => {
  try {
    const access = summaryAccess(Number(req.params.id), req.user);
    const { summary } = access;
    if (req.user.role === 'student') {
      if (!access.studentVisible) throw httpError(403, 'لا تملك صلاحية الوصول إلى هذا الملف');
    } else if (!access.canManage) {
      throw httpError(403, 'لا تملك صلاحية الوصول إلى هذا الملف');
    }
    const inline = req.query.download !== '1'
      && /^(application\/pdf|image\/|video\/|audio\/)/i.test(summary.file_mime || '');
    send(req, res, 'summary', summary.file, summary.file_name, { inline });
  } catch (error) {
    next(error);
  }
});

export default router;
