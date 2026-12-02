import express from 'express';
import { all, deleteAsset, get, nowIso, run, setSetting, tx } from '../db.js';
import { requireRole } from '../auth.js';
import {
  asyncHandler,
  bool,
  httpError,
  text,
  validateNationalId,
  validatePassword,
  validatePhone,
  validateUsername
} from '../util.js';
import { decryptNationalId, encryptNationalId, hashNationalId, hashPassword, maskNationalId } from '../security.js';

const router = express.Router();
router.use(requireRole('developer'));

const ROLES = ['developer', 'admin', 'student'];
const EDITABLE_ROLES = ['admin', 'student'];

function adminUser(row) {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    fullName: row.full_name,
    phone: row.phone || '',
    avatar: row.avatar || null,
    isActive: !!row.is_active,
    nationalIdMasked: maskNationalId(decryptNationalId(row.national_id_enc)),
    enrollmentsCount: row.enrollments_count ?? get('SELECT COUNT(*) AS n FROM course_students WHERE student_id = ?', row.id).n,
    summariesCount: row.summaries_count ?? get('SELECT COUNT(*) AS n FROM summaries WHERE student_id = ?', row.id).n,
    createdAt: row.created_at
  };
}

function recentSummaryDto(row) {
  return {
    id: row.id,
    week: row.week,
    title: row.title,
    courseName: row.course_name || '',
    studentName: row.student_name || '',
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function topCourseDto(row) {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    isActive: !!row.is_active,
    studentsCount: row.students_count,
    summariesCount: row.summaries_count,
    approvedCount: row.approved_count,
    pendingCount: row.pending_count
  };
}

router.get('/stats', asyncHandler(async (req, res) => {
  const count = (sql, ...p) => get(sql, ...p)?.n || 0;
  const stats = {
    users: count('SELECT COUNT(*) AS n FROM users'),
    students: count("SELECT COUNT(*) AS n FROM users WHERE role = 'student'"),
    admins: count("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'"),
    developers: count("SELECT COUNT(*) AS n FROM users WHERE role = 'developer'"),
    activeUsers: count('SELECT COUNT(*) AS n FROM users WHERE is_active = 1'),
    courses: count('SELECT COUNT(*) AS n FROM courses'),
    activeCourses: count('SELECT COUNT(*) AS n FROM courses WHERE is_active = 1'),
    summaries: count('SELECT COUNT(*) AS n FROM summaries'),
    pending: count("SELECT COUNT(*) AS n FROM summaries WHERE status = 'pending'"),
    approved: count("SELECT COUNT(*) AS n FROM summaries WHERE status = 'approved'"),
    rejected: count("SELECT COUNT(*) AS n FROM summaries WHERE status = 'rejected'"),
    messages: count('SELECT COUNT(*) AS n FROM messages')
  };
  const recentUsers = all(
    `SELECT u.*,
       (SELECT COUNT(*) FROM course_students cs WHERE cs.student_id = u.id) AS enrollments_count,
       (SELECT COUNT(*) FROM summaries s WHERE s.student_id = u.id) AS summaries_count
      FROM users u ORDER BY u.id DESC LIMIT 6`
  ).map(adminUser);
  const recentSummaries = all(
    `SELECT s.id, s.week, s.title, c.name AS course_name, u.full_name AS student_name,
       s.status, s.created_at, s.updated_at
      FROM summaries s JOIN courses c ON c.id = s.course_id JOIN users u ON u.id = s.student_id
      ORDER BY s.id DESC LIMIT 6`
  ).map(recentSummaryDto);
  const topCourses = all(
    `SELECT c.id, c.name, c.code, c.is_active,
       (SELECT COUNT(*) FROM course_students cs WHERE cs.course_id = c.id) AS students_count,
       (SELECT COUNT(*) FROM summaries s WHERE s.course_id = c.id) AS summaries_count,
       (SELECT COUNT(*) FROM summaries s WHERE s.course_id = c.id AND s.status = 'approved') AS approved_count,
       (SELECT COUNT(*) FROM summaries s WHERE s.course_id = c.id AND s.status = 'pending') AS pending_count
      FROM courses c ORDER BY students_count DESC, c.id DESC LIMIT 5`
  ).map(topCourseDto);
  res.json({ stats, recentUsers, recentSummaries, topCourses });
}));

router.get('/users', asyncHandler(async (req, res) => {
  const role = String(req.query.role || '');
  const q = String(req.query.q || '').trim();
  const where = [];
  const params = [];
  if (role && ROLES.includes(role)) {
    where.push('u.role = ?');
    params.push(role);
  }
  if (q) {
    where.push('(u.full_name LIKE ? OR u.username LIKE ? OR u.phone LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const rows = all(
    `SELECT u.*,
       (SELECT COUNT(*) FROM course_students cs WHERE cs.student_id = u.id) AS enrollments_count,
       (SELECT COUNT(*) FROM summaries s WHERE s.student_id = u.id) AS summaries_count
      FROM users u ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY u.id DESC`,
    ...params
  );
  res.json({ users: rows.map(adminUser) });
}));

router.post('/users', asyncHandler(async (req, res) => {
  const username = validateUsername(req.body?.username);
  const nationalId = validateNationalId(req.body?.nationalId);
  const password = validatePassword(req.body?.password);
  const role = String(req.body?.role || '');
  if (!EDITABLE_ROLES.includes(role)) throw httpError(400, 'نوع الحساب غير صالح');
  const fullName = text(req.body?.fullName, { min: 3, max: 120, label: 'الاسم الكامل', required: true });
  const phone = validatePhone(req.body?.phone, false);

  if (get('SELECT id FROM users WHERE lower(username) = lower(?)', username)) {
    throw httpError(409, 'اسم المستخدم مستخدم بالفعل');
  }
  const nidHash = hashNationalId(nationalId);
  if (get('SELECT id FROM users WHERE national_id_hash = ?', nidHash)) {
    throw httpError(409, 'الرقم القومي مسجل بالفعل');
  }
  const now = nowIso();
  const info = run(
    `INSERT INTO users(username, national_id_enc, national_id_hash, password_hash, role, full_name, phone,
      is_active, must_change_password, profile_completed, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, ?, ?, 1, 1, 1, ?, ?)`,
    username, encryptNationalId(nationalId), nidHash, await hashPassword(password), role, fullName, phone, now, now
  );
  const user = get('SELECT * FROM users WHERE id = ?', Number(info.lastInsertRowid));
  res.status(201).json({ user: adminUser(user), message: 'تم إنشاء الحساب بنجاح' });
}));

router.patch('/users/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const user = get('SELECT * FROM users WHERE id = ?', id);
  if (!user) throw httpError(404, 'المستخدم غير موجود');
  if (user.role === 'developer') throw httpError(400, 'لا يمكن تعديل حساب المطور عبر لوحة الإدارة');

  const fields = [];
  const params = [];
  if (req.body?.fullName !== undefined) {
    fields.push('full_name = ?');
    params.push(text(req.body.fullName, { min: 3, max: 120, label: 'الاسم الكامل', required: true }));
  }
  if (req.body?.phone !== undefined) {
    fields.push('phone = ?');
    params.push(validatePhone(req.body.phone, false));
  }
  if (req.body?.username !== undefined) {
    const username = validateUsername(req.body.username);
    const existing = get('SELECT id FROM users WHERE lower(username) = lower(?)', username);
    if (existing && existing.id !== id) throw httpError(409, 'اسم المستخدم مستخدم بالفعل');
    fields.push('username = ?');
    params.push(username);
  }
  if (req.body?.role !== undefined) {
    const role = String(req.body.role);
    if (!EDITABLE_ROLES.includes(role)) throw httpError(400, 'نوع الحساب غير صالح');
    if (id === req.user.id) throw httpError(400, 'لا يمكنك تغيير نوع حسابك');
    if (role !== user.role) {
      if (user.role === 'student' && get('SELECT 1 AS ok FROM summaries WHERE student_id = ? LIMIT 1', id)) {
        throw httpError(409, 'لا يمكن تغيير نوع الحساب لوجود ملخصات مرتبطة به');
      }
      fields.push('role = ?');
      params.push(role);
    }
  }
  if (req.body?.isActive !== undefined) {
    const active = bool(req.body.isActive, true);
    if (id === req.user.id && !active) throw httpError(400, 'لا يمكنك تعطيل حسابك الشخصي');
    fields.push('is_active = ?');
    params.push(active ? 1 : 0);
    if (!active) run('DELETE FROM sessions WHERE user_id = ?', id);
  }
  if (!fields.length) throw httpError(400, 'لا توجد تغييرات لحفظها');
  fields.push('updated_at = ?');
  params.push(nowIso(), id);
  run(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, ...params);
  const fresh = get('SELECT * FROM users WHERE id = ?', id);
  res.json({ user: adminUser(fresh), message: 'تم تحديث الحساب' });
}));

router.post('/users/:id/reset-password', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const user = get('SELECT * FROM users WHERE id = ?', id);
  if (!user) throw httpError(404, 'المستخدم غير موجود');
  const temp = `Zk@${Math.random().toString(36).slice(2, 10)}${Math.floor(Math.random() * 90 + 10)}`;
  const password = req.body?.password ? validatePassword(req.body.password) : temp;
  run(
    'UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = ? WHERE id = ?',
    await hashPassword(password), nowIso(), id
  );
  run('DELETE FROM sessions WHERE user_id = ?', id);
  res.json({
    ok: true,
    temporaryPassword: req.body?.password ? null : password,
    message: 'تم إعادة تعيين كلمة المرور وإلغاء جلسات المستخدم'
  });
}));

// حذف نهائي لحساب المستخدم وبياناته، مع حماية حساب المطور.
router.delete('/users/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const target = get('SELECT * FROM users WHERE id = ?', id);
  if (!target) throw httpError(404, 'المستخدم غير موجود');
  if (target.role === 'developer' || id === req.user.id) {
    throw httpError(400, 'لا يمكن حذف حساب مطور أو حسابك الشخصي');
  }
  const confirm = String(req.body?.confirm || '').trim();
  if (confirm !== target.username) {
    throw httpError(400, 'اكتب اسم المستخدم بالضبط لتأكيد الحذف');
  }
  const purge = bool(req.body?.purgeCourses, false);

  const assets = new Set();
  const summaryIds = new Set();
  if (target.avatar) assets.add(target.avatar);

  for (const row of all('SELECT id, file FROM summaries WHERE student_id = ?', id)) {
    summaryIds.add(row.id);
    if (row.file) assets.add(row.file);
  }
  const createdCourses = all('SELECT id, image FROM courses WHERE created_by = ?', id);
  let deletedCourses = 0;

  tx(() => {
    if (purge) {
      for (const course of createdCourses) {
        for (const row of all('SELECT id, file FROM summaries WHERE course_id = ?', course.id)) {
          summaryIds.add(row.id);
          if (row.file) assets.add(row.file);
        }
        if (course.image) assets.add(course.image);
        // الحذف يتكفل به cascading: شاتات، رسائل، طلاب، وملخصات المجموعة.
        run('DELETE FROM courses WHERE id = ?', course.id);
        deletedCourses += 1;
      }
    } else if (createdCourses.length) {
      // الاحتفاظ بالمجموعات ونقل ملكيتها للمطور الحالي.
      run('UPDATE courses SET created_by = ?, updated_at = ? WHERE created_by = ?', req.user.id, nowIso(), id);
    }

    run('UPDATE summaries SET reviewed_by = NULL WHERE reviewed_by = ?', id);
    run('DELETE FROM users WHERE id = ?', id);
    for (const name of assets) deleteAsset(name);
  });

  res.json({
    ok: true,
    message: 'تم حذف الحساب نهائياً',
    deletedCourses,
    deletedSummaries: summaryIds.size,
    deletedFiles: assets.size
  });
}));

// إحصاءات التخزين وتنظيف الملفات غير المرتبطة بأي سجل.
router.get('/storage', asyncHandler(async (req, res) => {
  const rows = all('SELECT name, size FROM assets');
  const bytes = rows.reduce((sum, row) => sum + Number(row.size || 0), 0);
  res.json({
    files: rows.length,
    bytes,
    megabytes: Math.round((bytes / 1024 / 1024) * 10) / 10,
    limitMb: Number(process.env.MAX_FILE_MB || 20)
  });
}));

router.post('/storage/cleanup', asyncHandler(async (req, res) => {
  const referenced = new Set([
    ...all('SELECT avatar AS name FROM users WHERE avatar IS NOT NULL').map((r) => r.name),
    ...all('SELECT image AS name FROM courses WHERE image IS NOT NULL').map((r) => r.name),
    ...all('SELECT file AS name FROM summaries WHERE file IS NOT NULL').map((r) => r.name)
  ]);
  const orphans = all('SELECT name, size FROM assets').filter((row) => !referenced.has(row.name));
  let bytes = 0;
  tx(() => {
    for (const row of orphans) {
      deleteAsset(row.name);
      bytes += Number(row.size || 0);
    }
  });
  res.json({
    ok: true,
    removed: orphans.length,
    megabytes: Math.round((bytes / 1024 / 1024) * 10) / 10,
    message: orphans.length ? 'تم حذف الملفات غير المستخدمة' : 'لا توجد ملفات غير مستخدمة'
  });
}));

router.get('/courses', asyncHandler(async (req, res) => {
  const rows = all(
    `SELECT c.id, c.name, c.code, c.description, c.image, c.is_active, c.created_by,
       u.full_name AS creator_name, c.created_at,
       (SELECT COUNT(*) FROM course_students cs WHERE cs.course_id = c.id) AS students_count,
       (SELECT COUNT(*) FROM summaries s WHERE s.course_id = c.id) AS summaries_count,
       (SELECT COUNT(*) FROM summaries s WHERE s.course_id = c.id AND s.status = 'approved') AS approved_count,
       (SELECT COUNT(*) FROM summaries s WHERE s.course_id = c.id AND s.status = 'pending') AS pending_count
      FROM courses c JOIN users u ON u.id = c.created_by ORDER BY c.id DESC`
  );
  const courses = rows.map((row) => ({
    id: row.id,
    name: row.name,
    code: row.code,
    description: row.description,
    image: row.image,
    isActive: !!row.is_active,
    createdBy: row.created_by,
    creatorName: row.creator_name,
    studentsCount: row.students_count,
    summariesCount: row.summaries_count,
    approvedCount: row.approved_count,
    pendingCount: row.pending_count,
    createdAt: row.created_at
  }));
  res.json({ courses });
}));

const SETTING_KEYS = new Set([
  'platform_name', 'faculty_name', 'university_name', 'support_email', 'allow_student_leave'
]);

router.get('/settings', asyncHandler(async (req, res) => {
  const rows = all('SELECT key, value FROM settings');
  const settings = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  res.json({ settings });
}));

router.patch('/settings', asyncHandler(async (req, res) => {
  const body = req.body || {};
  for (const [key, value] of Object.entries(body)) {
    if (!SETTING_KEYS.has(key)) continue;
    setSetting(key, String(value ?? '').slice(0, 500));
  }
  const rows = all('SELECT key, value FROM settings');
  res.json({ settings: Object.fromEntries(rows.map((r) => [r.key, r.value])), message: 'تم حفظ الإعدادات' });
}));

router.get('/roles', asyncHandler(async (req, res) => {
  res.json({
    roles: [
      { id: 'developer', name: 'مطوّر المنصة', description: 'تحكم كامل في المنصة والحسابات والإعدادات' },
      { id: 'admin', name: 'أدمن', description: 'إنشاء المجموعات واعتماد الملخصات وإدارة شاتات المجموعات' },
      { id: 'student', name: 'طالب', description: 'الاشتراك في المجموعات ورفع الملخصات والمحادثة' }
    ]
  });
}));

export default router;
