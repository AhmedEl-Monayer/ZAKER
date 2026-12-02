import { all, get } from './db.js';
import { httpError } from './util.js';

export function courseAccess(courseId, user) {
  const course = get('SELECT * FROM courses WHERE id = ?', courseId);
  if (!course) throw httpError(404, 'المجموعة غير موجودة');
  const isDev = user.role === 'developer';
  const isAdmin = user.role === 'admin';
  const studentRow = get('SELECT * FROM course_students WHERE course_id = ? AND student_id = ?', courseId, user.id);
  return {
    course,
    isDev,
    isAdmin,
    isManager: isDev || isAdmin,
    isStudent: !!studentRow,
    studentRow,
    canView: isDev || isAdmin || !!studentRow
  };
}

export function requireCourseView(ctx) {
  if (!ctx.canView) throw httpError(403, 'لا تملك صلاحية الوصول إلى هذه المجموعة');
  return ctx;
}

export function requireCourseManager(ctx) {
  if (!ctx.isManager) throw httpError(403, 'هذه العملية متاحة للأدمن فقط');
  return ctx;
}

export function chatAccess(chatId, user) {
  const chat = get('SELECT * FROM chats WHERE id = ?', chatId);
  if (!chat) throw httpError(404, 'المحادثة غير موجودة');
  const ctx = courseAccess(chat.course_id, user);
  const canRead = ctx.canView;
  return {
    chat,
    course: ctx.course,
    ctx,
    canRead,
    canManage: ctx.isManager
  };
}

export function requireChatRead(access) {
  if (!access.canRead) throw httpError(403, 'لا تملك صلاحية الوصول إلى هذه المحادثة');
  return access;
}

export function canWriteChat(access) {
  if (!access.canRead) return false;
  if (access.ctx.isDev) return true;
  if (access.chat.is_locked) return access.ctx.isAdmin;
  if (access.ctx.isAdmin) return true;
  if (access.chat.write_mode !== 'all') return false;
  return access.ctx.isStudent;
}

export function chatAudienceIds(chat) {
  const ids = new Set();
  const course = get('SELECT * FROM courses WHERE id = ?', chat.course_id);
  if (course) ids.add(course.created_by);
  for (const row of all('SELECT student_id FROM course_students WHERE course_id = ?', chat.course_id)) ids.add(row.student_id);
  return [...ids];
}

export function courseMemberIds(courseId) {
  const ids = new Set();
  const course = get('SELECT created_by FROM courses WHERE id = ?', courseId);
  if (!course) return [];
  ids.add(course.created_by);
  for (const row of all('SELECT student_id FROM course_students WHERE course_id = ?', courseId)) ids.add(row.student_id);
  return [...ids];
}

export function summaryAccess(summaryId, user) {
  const summary = get('SELECT * FROM summaries WHERE id = ?', summaryId);
  if (!summary) throw httpError(404, 'الملخص غير موجود');
  const ctx = courseAccess(summary.course_id, user);
  const isOwner = summary.student_id === user.id;
  const canManage = ctx.isManager;
  const studentVisible = ctx.isStudent && (summary.status === 'approved' || isOwner);
  return { summary, ctx, isOwner, canManage, studentVisible };
}
