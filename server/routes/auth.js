import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { get, nowIso, run } from '../db.js';
import { COOKIE_NAME, IS_PROD, SESSION_DAYS } from '../config.js';
import {
  encryptNationalId,
  hashNationalId,
  hashPassword,
  randomToken,
  sha256,
  verifyPassword
} from '../security.js';
import {
  asyncHandler, httpError, publicUser, text, validateNationalId, validatePassword, validatePhone
} from '../util.js';
import { requireAuth } from '../auth.js';

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'محاولات دخول كثيرة. حاول بعد 15 دقيقة' }
});

const resetLimiter = rateLimit({
  windowMs: 30 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'محاولات كثيرة. حاول لاحقاً' }
});

// كليات كاملة قد تشترك في نفس IP؛ نسمح بعدد كافٍ من التسجيلات مع الحد من الإساءة.
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'محاولات تسجيل كثيرة. حاول بعد ساعة' }
});

function createSession(user, req, res) {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  run(
    'INSERT INTO sessions(token_hash, user_id, created_at, expires_at, user_agent) VALUES(?, ?, ?, ?, ?)',
    sha256(token), user.id, nowIso(), expires.toISOString(), String(req.headers['user-agent'] || '').slice(0, 300)
  );
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PROD,
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    path: '/'
  });
  run('UPDATE users SET last_login_at = ? WHERE id = ?', nowIso(), user.id);
  run('DELETE FROM sessions WHERE expires_at < ?', nowIso());
}

function findUserByLogin(identifier) {
  const user = get('SELECT * FROM users WHERE lower(username) = lower(?)', identifier);
  if (user) return user;
  // الحسابات الجديدة تُسجّل برقمها القومي كاسم مستخدم؛ نقبل الرقم القومي مباشرة أيضاً.
  if (/^\d{14}$/.test(identifier)) {
    return get('SELECT * FROM users WHERE national_id_hash = ?', hashNationalId(identifier));
  }
  return null;
}

router.post('/login', loginLimiter, asyncHandler(async (req, res) => {
  const identifier = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!identifier || !password) throw httpError(400, 'أدخل الرقم القومي أو اسم المستخدم وكلمة المرور');
  const user = findUserByLogin(identifier);
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    throw httpError(401, 'البيانات غير صحيحة. راجع الرقم القومي/اسم المستخدم وكلمة المرور');
  }
  if (!user.is_active) throw httpError(403, 'هذا الحساب معطل. تواصل مع مسؤول المنصة');
  createSession(user, req, res);
  res.json({ user: publicUser(user) });
}));

// تسجيل ذاتي للطلاب: الاسم والرقم القومي وكلمة المرور فقط، ثم يدخل مباشرة.
router.post('/register', registerLimiter, asyncHandler(async (req, res) => {
  const fullName = text(req.body?.fullName, { min: 3, max: 120, label: 'الاسم الكامل', required: true });
  const nationalId = validateNationalId(req.body?.nationalId);
  const phone = validatePhone(req.body?.phone, false);
  const password = validatePassword(req.body?.password);
  const nidHash = hashNationalId(nationalId);

  if (get('SELECT id FROM users WHERE national_id_hash = ?', nidHash)) {
    throw httpError(409, 'هذا الرقم القومي مسجل بالفعل. سجّل الدخول أو استعد كلمة المرور');
  }

  const now = nowIso();
  let info;
  try {
    info = run(
      `INSERT INTO users(username, national_id_enc, national_id_hash, password_hash, role, full_name, phone,
        is_active, must_change_password, profile_completed, created_at, updated_at)
       VALUES(?, ?, ?, ?, 'student', ?, ?, 1, 0, 1, ?, ?)`,
      nationalId, encryptNationalId(nationalId), nidHash, await hashPassword(password), fullName, phone, now, now
    );
  } catch (error) {
    if (/UNIQUE constraint/i.test(error.message)) {
      throw httpError(409, 'هذا الرقم القومي مسجل بالفعل. سجّل الدخول أو استعد كلمة المرور');
    }
    throw error;
  }
  const user = get('SELECT * FROM users WHERE id = ?', Number(info.lastInsertRowid));
  createSession(user, req, res);
  res.status(201).json({
    user: publicUser(user),
    message: 'تم إنشاء حسابك بنجاح. أهلاً بك في ذاكر'
  });
}));

router.post('/logout', requireAuth, asyncHandler(async (req, res) => {
  if (req.sessionHash) run('DELETE FROM sessions WHERE token_hash = ?', req.sessionHash);
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  res.json({ user: publicUser(req.user) });
}));

// يُستدعى مرة واحدة بعد مشاهدة الفيديو التعريفي حتى لا يظهر للطالب مرة أخرى.
router.post('/tutorial-seen', requireAuth, asyncHandler(async (req, res) => {
  if (!req.user.tutorial_seen) {
    run('UPDATE users SET tutorial_seen = 1, updated_at = ? WHERE id = ?', nowIso(), req.user.id);
  }
  res.json({ ok: true, user: publicUser({ ...req.user, tutorial_seen: 1 }) });
}));

router.post('/forgot-password', resetLimiter, asyncHandler(async (req, res) => {
  const nationalId = String(req.body?.nationalId || '').trim();
  if (!/^\d{14}$/.test(nationalId)) {
    throw httpError(400, 'أدخل الرقم القومي (14 رقماً)');
  }
  const user = get('SELECT * FROM users WHERE national_id_hash = ?', hashNationalId(nationalId));
  if (!user || !user.is_active) {
    throw httpError(400, 'الرقم القومي غير مسجل أو الحساب غير متاح');
  }
  const token = randomToken();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  run('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL', nowIso(), user.id);
  run(
    'INSERT INTO password_resets(user_id, token_hash, created_at, expires_at) VALUES(?, ?, ?, ?)',
    user.id, sha256(token), nowIso(), expiresAt
  );
  // In production this token is delivered by email. The platform has no SMTP by default,
  // so it is returned once to the verified owner of the account.
  res.json({ token, expiresAt, message: 'تم التحقق من الهوية. استخدم الرمز لتعيين كلمة مرور جديدة.' });
}));

router.post('/reset-password', resetLimiter, asyncHandler(async (req, res) => {
  const token = String(req.body?.token || '').trim();
  const password = validatePassword(req.body?.password);
  if (!token) throw httpError(400, 'رمز الاستعادة مطلوب');
  const reset = get('SELECT * FROM password_resets WHERE token_hash = ?', sha256(token));
  if (!reset || reset.used_at || new Date(reset.expires_at).getTime() < Date.now()) {
    throw httpError(400, 'رمز الاستعادة غير صالح أو منتهي');
  }
  const user = get('SELECT * FROM users WHERE id = ?', reset.user_id);
  if (!user || !user.is_active) throw httpError(400, 'الحساب غير متاح');
  run('UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?', await hashPassword(password), nowIso(), user.id);
  run('UPDATE password_resets SET used_at = ? WHERE id = ?', nowIso(), reset.id);
  run('DELETE FROM sessions WHERE user_id = ?', user.id);
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
}));

router.post('/change-password', requireAuth, asyncHandler(async (req, res) => {
  const current = String(req.body?.currentPassword || '');
  const next = validatePassword(req.body?.newPassword);
  if (!(await verifyPassword(current, req.user.password_hash))) {
    throw httpError(400, 'كلمة المرور الحالية غير صحيحة');
  }
  if (current === next) throw httpError(400, 'كلمة المرور الجديدة يجب أن تختلف عن الحالية');
  run(
    'UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?',
    await hashPassword(next), nowIso(), req.user.id
  );
  if (req.sessionHash) {
    run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', req.user.id, req.sessionHash);
  }
  res.json({ ok: true });
}));

export default router;
