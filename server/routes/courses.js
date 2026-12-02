import express from 'express';
import { all, get, nowIso, run, setting } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { courseAccess, courseMemberIds, requireCourseManager, requireCourseView } from '../access.js';
import { notifyUsers } from '../notify.js';
import { asyncHandler, bool, httpError, text } from '../util.js';
import { courseUpload, removeUpload } from '../uploads.js';

const router = express.Router();
router.use(requireAuth);

function courseCounts(courseId) {
  return {
    studentsCount: get('SELECT COUNT(*) AS n FROM course_students WHERE course_id = ?', courseId).n,
    summariesCount: get('SELECT COUNT(*) AS n FROM summaries WHERE course_id = ?', courseId).n,
    approvedCount: get("SELECT COUNT(*) AS n FROM summaries WHERE course_id = ? AND status = 'approved'", courseId).n,
    pendingCount: get("SELECT COUNT(*) AS n FROM summaries WHERE course_id = ? AND status = 'pending'", courseId).n
  };
}

function creator(courseId) {
  return get(
    `SELECT u.id, u.full_name, u.avatar FROM users u
     JOIN courses c ON c.created_by = u.id WHERE c.id = ?`,
    courseId
  );
}

function listDto(row, user) {
  const owner = creator(row.id);
  const membership = get('SELECT joined_at FROM course_students WHERE course_id = ? AND student_id = ?', row.id, user.id);
  const general = get('SELECT id FROM chats WHERE course_id = ?', row.id);
  const manager = user.role === 'developer' || user.role === 'admin';
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    description: row.description,
    image: row.image,
    isActive: !!row.is_active,
    createdBy: row.created_by,
    creatorName: owner?.full_name || '',
    creatorAvatar: owner?.avatar || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...courseCounts(row.id),
    joined: !!membership,
    joinedAt: membership?.joined_at || null,
    generalChatId: general?.id || null,
    canManage: manager
  };
}

router.get('/', asyncHandler(async (req, res) => {
  const user = req.user;
  const rows = user.role === 'student'
    ? all('SELECT * FROM courses WHERE is_active = 1 ORDER BY id DESC')
    : all('SELECT * FROM courses ORDER BY id DESC');
  res.json({ courses: rows.map((row) => listDto(row, user)) });
}));

router.post('/', requireRole('admin', 'developer'), courseUpload, asyncHandler(async (req, res) => {
  const name = text(req.body?.name, { min: 3, max: 120, label: 'اسم المجموعة', required: true });
  const code = text(req.body?.code, { max: 24, label: 'كود المادة' });
  const description = text(req.body?.description, { max: 3000, label: 'الوصف' });
  const now = nowIso();
  const info = run(
    'INSERT INTO courses(name, code, description, image, created_by, is_active, created_at, updated_at) VALUES(?, ?, ?, ?, ?, 1, ?, ?)',
    name, code, description, req.file?.filename || null, req.user.id, now, now
  );
  const courseId = Number(info.lastInsertRowid);
  run("INSERT INTO chats(course_id, write_mode, is_locked, created_at) VALUES(?, 'all', 0, ?)", courseId, now);
  res.status(201).json({
    course: listDto(get('SELECT * FROM courses WHERE id = ?', courseId), req.user),
    message: 'تم إنشاء مجموعة المادة بنجاح، وتم تجهيز الشات الخاص بها'
  });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const ctx = requireCourseView(courseAccess(Number(req.params.id), req.user));
  const course = get('SELECT * FROM courses WHERE id = ?', ctx.course.id);
  const base = listDto(course, req.user);
  const generalChat = get('SELECT * FROM chats WHERE course_id = ?', course.id);
  res.json({
    course: {
      ...base,
      creatorPhone: get('SELECT phone FROM users WHERE id = ?', course.created_by)?.phone || '',
      generalChat: generalChat ? {
        id: generalChat.id,
        writeMode: generalChat.write_mode,
        isLocked: !!generalChat.is_locked
      } : null,
      permissions: {
        canManage: ctx.isManager,
        isOwner: ctx.isDev || (ctx.isAdmin && course.created_by === req.user.id),
        canLeave: setting('allow_student_leave', '1') === '1'
      }
    }
  });
}));

router.patch('/:id', requireRole('admin', 'developer'), courseUpload, asyncHandler(async (req, res) => {
  const ctx = requireCourseManager(courseAccess(Number(req.params.id), req.user));
  const course = ctx.course;
  const fields = [];
  const params = [];
  if (req.body?.name !== undefined) {
    fields.push('name = ?');
    params.push(text(req.body.name, { min: 3, max: 120, label: 'اسم المجموعة', required: true }));
  }
  if (req.body?.code !== undefined) {
    fields.push('code = ?');
    params.push(text(req.body.code, { max: 24, label: 'كود المادة' }));
  }
  if (req.body?.description !== undefined) {
    fields.push('description = ?');
    params.push(text(req.body.description, { max: 3000, label: 'الوصف' }));
  }
  if (req.body?.isActive !== undefined) {
    fields.push('is_active = ?');
    params.push(bool(req.body.isActive, true) ? 1 : 0);
  }
  if (req.file) {
    fields.push('image = ?');
    params.push(req.file.filename);
  }
  if (!fields.length) throw httpError(400, 'لا توجد تغييرات لحفظها');
  fields.push('updated_at = ?');
  params.push(nowIso(), course.id);
  run(`UPDATE courses SET ${fields.join(', ')} WHERE id = ?`, ...params);
  if (req.file && course.image) removeUpload('course', course.image);
  const fresh = get('SELECT * FROM courses WHERE id = ?', course.id);
  notifyUsers(courseMemberIds(course.id), {
    type: 'course_update',
    title: 'تحديث بيانات المجموعة',
    body: `تم تحديث بيانات مجموعة ${fresh.name}`,
    link: req.user.role === 'student' ? `/student/courses/${course.id}` : `/admin/courses/${course.id}`
  }, { excludeUserId: req.user.id });
  res.json({ course: listDto(fresh, req.user), message: 'تم تحديث المجموعة' });
}));

router.post('/:id/join', requireRole('student'), asyncHandler(async (req, res) => {
  const ctx = courseAccess(Number(req.params.id), req.user);
  if (!ctx.course.is_active) throw httpError(403, 'هذه المجموعة غير متاحة للاشتراك حالياً');
  if (ctx.isStudent) throw httpError(409, 'أنت مشترك في هذه المجموعة بالفعل');
  run('INSERT INTO course_students(course_id, student_id, joined_at) VALUES(?, ?, ?)', ctx.course.id, req.user.id, nowIso());
  notifyUsers([ctx.course.created_by], {
    type: 'course_join',
    title: 'طالب جديد في المجموعة',
    body: `${req.user.full_name} اشترك في مجموعة ${ctx.course.name}`,
    link: `/admin/courses/${ctx.course.id}`
  });
  res.json({ ok: true, message: 'تم الاشتراك في المجموعة. أصبح بإمكانك رفع الملخصات والسؤال في الشات.' });
}));

router.delete('/:id/join', requireRole('student'), asyncHandler(async (req, res) => {
  const ctx = courseAccess(Number(req.params.id), req.user);
  if (!ctx.isStudent) throw httpError(400, 'أنت غير مشترك في هذه المجموعة');
  if (setting('allow_student_leave', '1') !== '1') {
    throw httpError(403, 'إلغاء الاشتراك غير متاح حالياً. تواصل مع إدارة المنصة');
  }
  run('DELETE FROM course_students WHERE course_id = ? AND student_id = ?', ctx.course.id, req.user.id);
  notifyUsers([ctx.course.created_by], {
    type: 'course_leave',
    title: 'إلغاء اشتراك طالب',
    body: `${req.user.full_name} ألغى اشتراكه في مجموعة ${ctx.course.name}`,
    link: `/admin/courses/${ctx.course.id}`
  });
  res.json({ ok: true, message: 'تم إلغاء الاشتراك' });
}));

router.get('/:id/students', requireRole('admin', 'developer'), asyncHandler(async (req, res) => {
  const ctx = requireCourseManager(courseAccess(Number(req.params.id), req.user));
  const students = all(
    `SELECT u.id, u.full_name, u.username, u.avatar, u.phone, cs.joined_at,
       (SELECT COUNT(*) FROM summaries s WHERE s.student_id = u.id AND s.course_id = ?) AS summaries_count,
       (SELECT COUNT(*) FROM summaries s WHERE s.student_id = u.id AND s.course_id = ? AND s.status = 'approved') AS approved_count,
       (SELECT COUNT(*) FROM summaries s WHERE s.student_id = u.id AND s.course_id = ? AND s.status = 'pending') AS pending_count
      FROM course_students cs JOIN users u ON u.id = cs.student_id
      WHERE cs.course_id = ? ORDER BY cs.joined_at DESC`,
    ctx.course.id, ctx.course.id, ctx.course.id, ctx.course.id
  ).map((row) => ({
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    avatar: row.avatar,
    phone: row.phone,
    joinedAt: row.joined_at,
    summariesCount: row.summaries_count,
    approvedCount: row.approved_count,
    pendingCount: row.pending_count
  }));
  res.json({ students });
}));

router.delete('/:id/students/:studentId', requireRole('admin', 'developer'), asyncHandler(async (req, res) => {
  const ctx = requireCourseManager(courseAccess(Number(req.params.id), req.user));
  const studentId = Number(req.params.studentId);
  const membership = get('SELECT * FROM course_students WHERE course_id = ? AND student_id = ?', ctx.course.id, studentId);
  if (!membership) throw httpError(404, 'الطالب غير مشترك في المجموعة');
  run('DELETE FROM course_students WHERE course_id = ? AND student_id = ?', ctx.course.id, studentId);
  notifyUsers([studentId], {
    type: 'course_removed',
    title: 'تمت إزالتك من المجموعة',
    body: `تمت إزالتك من مجموعة ${ctx.course.name} بواسطة إدارة المنصة`,
    link: '/student/courses'
  });
  res.json({ ok: true, message: 'تمت إزالة الطالب من المجموعة' });
}));

export default router;
