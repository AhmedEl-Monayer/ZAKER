import express from 'express';
import { all, get, nowIso, run } from '../db.js';
import { requireAuth } from '../auth.js';
import { canWriteChat, chatAccess, chatAudienceIds, requireChatRead } from '../access.js';
import { broadcastChat, notifyUsers } from '../notify.js';
import { asyncHandler, bool, httpError, text } from '../util.js';

const router = express.Router();
router.use(requireAuth);

function messageDto(row, userId) {
  return {
    id: row.id,
    chatId: row.chat_id,
    body: row.body,
    createdAt: row.created_at,
    isMine: row.sender_id === userId,
    sender: {
      id: row.sender_id,
      fullName: row.sender_name,
      avatar: row.sender_avatar,
      role: row.sender_role
    }
  };
}

function chatDto(access, userId) {
  const { chat, course, ctx } = access;
  return {
    id: chat.id,
    courseId: chat.course_id,
    courseName: course.name,
    courseCode: course.code,
    writeMode: chat.write_mode,
    isLocked: !!chat.is_locked,
    canWrite: canWriteChat(access),
    canManage: access.canManage,
    canRemoveMembers: ctx.isManager,
    isOwner: ctx.isDev || (ctx.isAdmin && course.created_by === userId)
  };
}

router.get('/mine', asyncHandler(async (req, res) => {
  const user = req.user;
  const rows = user.role === 'student'
    ? all(
        `SELECT ch.* FROM chats ch JOIN course_students cs ON cs.course_id = ch.course_id
         WHERE cs.student_id = ? ORDER BY ch.id DESC`,
        user.id
      )
    : all('SELECT * FROM chats ORDER BY id DESC');
  const chats = rows.map((row) => {
    const access = chatAccess(row.id, user);
    const last = get(
      `SELECT m.*, u.full_name AS sender_name FROM messages m JOIN users u ON u.id = m.sender_id
       WHERE m.chat_id = ? AND m.is_deleted = 0 ORDER BY m.id DESC LIMIT 1`,
      row.id
    );
    return {
      ...chatDto(access, user.id),
      lastMessage: last ? { body: last.body, createdAt: last.created_at, senderName: last.sender_name } : null
    };
  });
  res.json({ chats });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const access = requireChatRead(chatAccess(Number(req.params.id), req.user));
  const members = [];
  const owner = get('SELECT id, full_name, avatar, role FROM users WHERE id = ?', access.course.created_by);
  if (owner) members.push(owner);
  for (const row of all(
    `SELECT u.id, u.full_name, u.avatar, u.role FROM course_students cs JOIN users u ON u.id = cs.student_id
     WHERE cs.course_id = ? ORDER BY u.full_name`,
    access.course.id
  )) members.push(row);
  const unique = [...new Map(members.map((m) => [m.id, m])).values()];
  res.json({ chat: chatDto(access, req.user.id), members: unique });
}));

router.get('/:id/messages', asyncHandler(async (req, res) => {
  const access = requireChatRead(chatAccess(Number(req.params.id), req.user));
  const after = Number(req.query.after) || 0;
  const limit = Math.min(Math.max(Number(req.query.limit) || 80, 1), 200);
  let rows;
  if (after > 0) {
    rows = all(
      `SELECT m.*, u.full_name AS sender_name, u.avatar AS sender_avatar, u.role AS sender_role
       FROM messages m JOIN users u ON u.id = m.sender_id
       WHERE m.chat_id = ? AND m.id > ? AND m.is_deleted = 0 ORDER BY m.id ASC LIMIT ?`,
      access.chat.id, after, limit
    );
  } else {
    rows = all(
      `SELECT * FROM (
         SELECT m.*, u.full_name AS sender_name, u.avatar AS sender_avatar, u.role AS sender_role
         FROM messages m JOIN users u ON u.id = m.sender_id
         WHERE m.chat_id = ? AND m.is_deleted = 0 ORDER BY m.id DESC LIMIT ?
       ) ORDER BY id ASC`,
      access.chat.id, limit
    );
  }
  res.json({
    messages: rows.map((row) => messageDto(row, req.user.id)),
    canWrite: canWriteChat(access),
    chat: chatDto(access, req.user.id)
  });
}));

router.post('/:id/messages', asyncHandler(async (req, res) => {
  const access = requireChatRead(chatAccess(Number(req.params.id), req.user));
  if (!canWriteChat(access)) {
    throw httpError(403, access.chat.is_locked ? 'المحادثة مغلقة مؤقتاً' : 'الكتابة في هذه المحادثة غير متاحة لك');
  }
  const body = text(req.body?.body, { min: 1, max: 2000, label: 'الرسالة', required: true });
  const info = run(
    'INSERT INTO messages(chat_id, sender_id, body, created_at) VALUES(?, ?, ?, ?)',
    access.chat.id, req.user.id, body, nowIso()
  );
  const row = get(
    `SELECT m.*, u.full_name AS sender_name, u.avatar AS sender_avatar, u.role AS sender_role
     FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?`,
    Number(info.lastInsertRowid)
  );
  const dto = messageDto(row, req.user.id);
  broadcastChat(access.chat.id, 'message', { message: dto, chatId: access.chat.id }, req.user.id);
  notifyUsers(chatAudienceIds(access.chat).filter((id) => id !== req.user.id), {
    type: 'message',
    title: `رسالة جديدة في ${access.course.name}`,
    body: body.length > 120 ? `${body.slice(0, 117)}...` : body,
    link: `/chat/${access.chat.id}`,
    dedupeKey: `chat:${access.chat.id}`
  });
  res.status(201).json({ message: dto });
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const access = requireChatRead(chatAccess(Number(req.params.id), req.user));
  if (!access.canManage) throw httpError(403, 'لا تملك صلاحية إدارة هذه المحادثة');
  const fields = [];
  const params = [];
  if (req.body?.writeMode !== undefined) {
    const mode = String(req.body.writeMode);
    if (!['all', 'staff', 'readonly'].includes(mode)) throw httpError(400, 'صلاحية الكتابة غير صالحة');
    fields.push('write_mode = ?');
    params.push(mode);
  }
  if (req.body?.isLocked !== undefined) {
    fields.push('is_locked = ?');
    params.push(bool(req.body.isLocked) ? 1 : 0);
  }
  if (!fields.length) throw httpError(400, 'لا توجد تغييرات لحفظها');
  params.push(access.chat.id);
  run(`UPDATE chats SET ${fields.join(', ')} WHERE id = ?`, ...params);
  const fresh = get('SELECT * FROM chats WHERE id = ?', access.chat.id);
  const dto = chatDto(chatAccess(fresh.id, req.user), req.user.id);
  broadcastChat(fresh.id, 'chat:update', { chat: dto });
  res.json({ chat: dto, message: 'تم تحديث إعدادات المحادثة' });
}));

router.delete('/:id/members/:studentId', asyncHandler(async (req, res) => {
  const access = requireChatRead(chatAccess(Number(req.params.id), req.user));
  if (!access.ctx.isManager) throw httpError(403, 'هذه العملية متاحة للأدمن فقط');
  const studentId = Number(req.params.studentId);
  const membership = get('SELECT * FROM course_students WHERE course_id = ? AND student_id = ?', access.course.id, studentId);
  if (!membership) throw httpError(404, 'الطالب ليس عضواً في هذه المجموعة');
  run('DELETE FROM course_students WHERE id = ?', membership.id);
  notifyUsers([studentId], {
    type: 'chat_removed',
    title: 'إزالة من المجموعة',
    body: `تمت إزالتك من شات مجموعة ${access.course.name}`,
    link: '/student/courses'
  });
  res.json({ ok: true, message: 'تمت إزالة الطالب من المجموعة' });
}));

export default router;
