import express from 'express';
import { all, get, nowIso, run } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { courseAccess, requireCourseView, summaryAccess } from '../access.js';
import { notifyUsers } from '../notify.js';
import { asyncHandler, httpError, optionalId, text } from '../util.js';
import { MAX_WEEK } from '../config.js';
import { fixOriginalName, removeUpload, summaryUpload, validateSummaryFile } from '../uploads.js';

const router = express.Router();
router.use(requireAuth);

const STATUSES = ['pending', 'approved', 'rejected'];

function parseWeek(value) {
  const week = Number(value);
  if (!Number.isInteger(week) || week < 1 || week > MAX_WEEK) {
    throw httpError(400, `اختر أسبوعاً من 1 إلى ${MAX_WEEK}`);
  }
  return week;
}

function summaryDto(row, user) {
  const course = get('SELECT id, name, code FROM courses WHERE id = ?', row.course_id);
  const student = get('SELECT id, full_name, avatar FROM users WHERE id = ?', row.student_id);
  const reviewer = row.reviewed_by ? get('SELECT id, full_name FROM users WHERE id = ?', row.reviewed_by) : null;
  const manager = user.role === 'developer' || user.role === 'admin';
  const owner = row.student_id === user.id;
  return {
    id: row.id,
    courseId: row.course_id,
    courseName: course?.name || '',
    courseCode: course?.code || '',
    studentId: row.student_id,
    studentName: student?.full_name || '',
    studentAvatar: student?.avatar || null,
    week: row.week,
    title: row.title,
    description: row.description || '',
    fileName: row.file_name,
    fileSize: row.file_size,
    fileMime: row.file_mime,
    status: row.status,
    rejectionReason: row.rejection_reason || '',
    reviewedBy: reviewer?.full_name || null,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    canEdit: owner,
    canDelete: owner || manager,
    canReview: manager
  };
}

function notifyAdmins(course, actorId, summary) {
  const ids = all("SELECT id FROM users WHERE role IN ('developer','admin') AND is_active = 1")
    .map((row) => row.id);
  if (!ids.includes(course.created_by)) ids.push(course.created_by);
  notifyUsers(ids, {
    type: 'summary_new',
    title: 'ملخص جديد بانتظار المراجعة',
    body: `${summary.title} · الأسبوع ${summary.week} · ${course.name}`,
    link: '/admin/approvals'
  }, { excludeUserId: actorId });
}

router.get('/', asyncHandler(async (req, res) => {
  const user = req.user;
  const manager = user.role === 'developer' || user.role === 'admin';
  const courseId = optionalId(req.query.courseId);
  const week = req.query.week ? parseWeek(req.query.week) : null;
  const status = STATUSES.includes(String(req.query.status || '')) ? String(req.query.status) : null;
  const mine = req.query.mine === '1';
  const query = String(req.query.q || '').trim().toLowerCase();
  const studentId = manager ? optionalId(req.query.studentId) : null;

  const where = [];
  const params = [];
  if (manager) {
    if (status) { where.push('s.status = ?'); params.push(status); }
    if (studentId) { where.push('s.student_id = ?'); params.push(studentId); }
  } else {
    where.push('s.course_id IN (SELECT course_id FROM course_students WHERE student_id = ?)');
    params.push(user.id);
    where.push("(s.status = 'approved' OR s.student_id = ?)");
    params.push(user.id);
  }
  if (courseId) { where.push('s.course_id = ?'); params.push(courseId); }
  if (week) { where.push('s.week = ?'); params.push(week); }
  if (mine) { where.push('s.student_id = ?'); params.push(user.id); }
  if (query) {
    where.push('(LOWER(s.title) LIKE ? OR LOWER(s.description) LIKE ? OR LOWER(u.full_name) LIKE ?)');
    params.push(`%${query}%`, `%${query}%`, `%${query}%`);
  }

  const rows = all(
    `SELECT s.* FROM summaries s JOIN users u ON u.id = s.student_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY s.week ASC, s.created_at DESC`,
    ...params
  );
  res.json({ summaries: rows.map((row) => summaryDto(row, user)) });
}));

router.get('/mine', requireRole('student'), asyncHandler(async (req, res) => {
  const rows = all('SELECT * FROM summaries WHERE student_id = ? ORDER BY course_id, week', req.user.id);
  res.json({ summaries: rows.map((row) => summaryDto(row, req.user)) });
}));

router.get('/pending', requireRole('admin', 'developer'), asyncHandler(async (req, res) => {
  const rows = all("SELECT * FROM summaries WHERE status = 'pending' ORDER BY created_at ASC");
  res.json({ summaries: rows.map((row) => summaryDto(row, req.user)) });
}));

// تغطية الأسابيع: كم ملخص معتمد لكل أسبوع وكم طالباً لم يرفع ملخص ذلك الأسبوع.
router.get('/coverage', asyncHandler(async (req, res) => {
  const courseId = optionalId(req.query.courseId, 'المجموعة');
  if (!courseId) throw httpError(400, 'اختر المجموعة أولاً');
  const user = req.user;
  const ctx = courseAccess(courseId, user);
  requireCourseView(ctx);
  const total = get('SELECT COUNT(*) AS n FROM course_students WHERE course_id = ?', courseId).n;
  const rows = all(
    `SELECT week, COUNT(*) AS approved FROM summaries
     WHERE course_id = ? AND status = 'approved' GROUP BY week ORDER BY week`,
    courseId
  );
  const byWeek = new Map(rows.map((row) => [row.week, row.approved]));
  const coverage = Array.from({ length: MAX_WEEK }, (_, index) => {
    const week = index + 1;
    const approved = byWeek.get(week) || 0;
    return { week, approved, missing: Math.max(0, total - approved), covered: total > 0 && approved >= total };
  });
  res.json({ totalStudents: total, coverage });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const access = summaryAccess(Number(req.params.id), req.user);
  const { summary, ctx } = access;
  if (req.user.role === 'student') {
    requireCourseView(ctx);
    if (!access.studentVisible) throw httpError(403, 'هذا الملخص لم تتم الموافقة عليه بعد');
  }
  res.json({
    summary: summaryDto(summary, req.user),
    canReview: access.canManage,
    canEdit: access.isOwner,
    canDelete: access.isOwner || access.canManage
  });
}));

router.post('/', requireRole('student'), summaryUpload, asyncHandler(async (req, res) => {
  const courseId = Number(req.body?.courseId);
  const ctx = courseAccess(courseId, req.user);
  requireCourseView(ctx);
  if (!ctx.isStudent) throw httpError(403, 'يجب الاشتراك في المجموعة أولاً');
  if (!ctx.course.is_active) throw httpError(403, 'هذه المجموعة غير متاحة حالياً');
  const week = parseWeek(req.body?.week);
  const title = req.body?.title !== undefined
    ? text(req.body.title, { min: 3, max: 160, label: 'عنوان الملخص', required: true })
    : `ملخص ${ctx.course.name} - الأسبوع ${week}`;
  const description = text(req.body?.description, { max: 4000, label: 'الوصف' });
  if (!req.file) throw httpError(400, 'اختر ملف الملخص أولاً');
  validateSummaryFile(req.file);

  const now = nowIso();
  const existing = get('SELECT * FROM summaries WHERE course_id = ? AND student_id = ? AND week = ?', courseId, req.user.id, week);
  let id;
  if (existing) {
    run(
      `UPDATE summaries SET title = ?, description = ?, file = ?, file_name = ?, file_size = ?, file_mime = ?,
       status = 'pending', rejection_reason = NULL, reviewed_by = NULL, reviewed_at = NULL, updated_at = ? WHERE id = ?`,
      title, description, req.file.filename, fixOriginalName(req.file.originalname), req.file.size, req.file.mimetype, now, existing.id
    );
    id = existing.id;
    removeUpload('summary', existing.file);
  } else {
    const info = run(
      `INSERT INTO summaries(course_id, student_id, week, title, description, file, file_name, file_size, file_mime,
        status, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      courseId, req.user.id, week, title, description, req.file.filename, fixOriginalName(req.file.originalname),
      req.file?.size || null, req.file?.mimetype || null, now, now
    );
    id = Number(info.lastInsertRowid);
  }
  const summary = get('SELECT * FROM summaries WHERE id = ?', id);
  notifyAdmins(ctx.course, req.user.id, summary);
  res.status(201).json({
    summary: summaryDto(summary, req.user),
    message: existing
      ? 'تم تحديث ملخص الأسبوع وإعادة إرساله للمراجعة'
      : 'تم رفع الملخص بنجاح. سيظهر للطلاب بعد موافقة الأدمن.'
  });
}));

router.patch('/:id', requireRole('student'), summaryUpload, asyncHandler(async (req, res) => {
  const access = summaryAccess(Number(req.params.id), req.user);
  if (!access.isOwner) throw httpError(403, 'يمكنك تعديل ملخصاتك فقط');
  const summary = access.summary;
  const fields = [];
  const params = [];
  if (req.body?.week !== undefined) { fields.push('week = ?'); params.push(parseWeek(req.body.week)); }
  if (req.body?.title !== undefined) { fields.push('title = ?'); params.push(text(req.body.title, { min: 3, max: 160, label: 'عنوان الملخص', required: true })); }
  if (req.body?.description !== undefined) { fields.push('description = ?'); params.push(text(req.body.description, { max: 4000, label: 'الوصف' })); }
  if (req.file) {
    validateSummaryFile(req.file);
    fields.push('file = ?', 'file_name = ?', 'file_size = ?', 'file_mime = ?');
    params.push(req.file.filename, fixOriginalName(req.file.originalname), req.file.size, req.file.mimetype);
    removeUpload('summary', summary.file);
  }
  if (!fields.length) throw httpError(400, 'لا توجد تغييرات لحفظها');
  fields.push("status = 'pending'", 'rejection_reason = NULL', 'reviewed_by = NULL', 'reviewed_at = NULL', 'updated_at = ?');
  params.push(nowIso(), summary.id);
  try {
    run(`UPDATE summaries SET ${fields.join(', ')} WHERE id = ?`, ...params);
  } catch (error) {
    if (/UNIQUE constraint/i.test(error.message)) {
      throw httpError(409, 'لديك ملخص آخر لهذا الأسبوع في نفس المجموعة');
    }
    throw error;
  }
  const fresh = get('SELECT * FROM summaries WHERE id = ?', summary.id);
  notifyAdmins(access.ctx.course, req.user.id, fresh);
  res.json({ summary: summaryDto(fresh, req.user), message: 'تم حفظ التعديلات وإعادة الملخص للمراجعة' });
}));

router.post('/:id/review', requireRole('admin', 'developer'), asyncHandler(async (req, res) => {
  const access = summaryAccess(Number(req.params.id), req.user);
  if (!access.canManage) throw httpError(403, 'لا تملك صلاحية مراجعة الملخصات');
  const status = String(req.body?.status || '');
  if (!['approved', 'rejected'].includes(status)) throw httpError(400, 'القرار غير صالح');
  const reason = status === 'rejected'
    ? text(req.body?.rejectionReason, { max: 1000, label: 'سبب الرفض', required: true })
    : '';
  run(
    'UPDATE summaries SET status = ?, rejection_reason = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?',
    status, reason, req.user.id, nowIso(), nowIso(), access.summary.id
  );
  const fresh = get('SELECT * FROM summaries WHERE id = ?', access.summary.id);
  notifyUsers([access.summary.student_id], {
    type: status === 'approved' ? 'summary_approved' : 'summary_rejected',
    title: status === 'approved' ? 'تم اعتماد ملخصك' : 'تم رفض ملخصك',
    body: status === 'approved'
      ? `${fresh.title} · الأسبوع ${fresh.week} — أصبح متاحاً لكل الطلاب`
      : `${fresh.title} · الأسبوع ${fresh.week}${reason ? ` — السبب: ${reason}` : ''}`,
    link: `/summary/${fresh.id}`
  }, { excludeUserId: req.user.id });
  res.json({
    summary: summaryDto(fresh, req.user),
    message: status === 'approved' ? 'تم اعتماد الملخص ونشره للطلاب' : 'تم رفض الملخص وإبلاغ الطالب'
  });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const access = summaryAccess(Number(req.params.id), req.user);
  if (!access.isOwner && !access.canManage) throw httpError(403, 'لا تملك صلاحية حذف هذا الملخص');
  run('DELETE FROM summaries WHERE id = ?', access.summary.id);
  removeUpload('summary', access.summary.file);
  res.json({ ok: true, message: 'تم حذف الملخص' });
}));

export default router;
