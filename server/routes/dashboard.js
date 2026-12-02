import express from 'express';
import { all, get } from '../db.js';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../util.js';
import { decryptNationalId, maskNationalId } from '../security.js';
import { MAX_WEEK } from '../config.js';

const router = express.Router();
router.use(requireAuth);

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

function staffDashboard() {
  const count = (sql, ...params) => get(sql, ...params)?.n || 0;
  const stats = {
    users: count('SELECT COUNT(*) AS n FROM users'),
    students: count("SELECT COUNT(*) AS n FROM users WHERE role = 'student'"),
    admins: count("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'"),
    developers: count("SELECT COUNT(*) AS n FROM users WHERE role = 'developer'"),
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
  return { stats, recentUsers, recentSummaries, topCourses };
}

router.get('/', asyncHandler(async (req, res) => {
  const user = req.user;

  if (user.role === 'student') {
    const courses = all(
      `SELECT c.id, c.name, c.code, c.image, u.full_name AS creator_name,
         (SELECT COUNT(*) FROM course_students cs WHERE cs.course_id = c.id) AS students_count,
         (SELECT COUNT(*) FROM summaries s WHERE s.course_id = c.id AND s.status = 'approved') AS approved_count,
         (SELECT COUNT(*) FROM summaries s WHERE s.course_id = c.id AND s.status = 'pending') AS pending_count
        FROM courses c JOIN course_students cs ON cs.course_id = c.id JOIN users u ON u.id = c.created_by
        WHERE cs.student_id = ? ORDER BY c.id DESC`,
      user.id
    ).map((row) => ({
      id: row.id,
      name: row.name,
      code: row.code,
      image: row.image,
      creatorName: row.creator_name || '',
      studentsCount: row.students_count,
      approvedCount: row.approved_count,
      pendingCount: row.pending_count
    }));

    const uploads = get('SELECT COUNT(*) AS n FROM summaries WHERE student_id = ?', user.id).n;
    const approved = get("SELECT COUNT(*) AS n FROM summaries WHERE student_id = ? AND status = 'approved'", user.id).n;
    const pending = get("SELECT COUNT(*) AS n FROM summaries WHERE student_id = ? AND status = 'pending'", user.id).n;

    const uploadedWeeks = new Set(
      all('SELECT course_id, week FROM summaries WHERE student_id = ?', user.id)
        .map((row) => `${row.course_id}:${row.week}`)
    );
    const allMissing = [];
    for (const course of courses) {
      for (let week = 1; week <= MAX_WEEK; week += 1) {
        if (!uploadedWeeks.has(`${course.id}:${week}`)) {
          allMissing.push({ courseId: course.id, courseName: course.name, week, status: 'missing' });
        }
      }
    }
    allMissing.sort((a, b) => a.courseId - b.courseId || a.week - b.week);

    const recentSummaries = all(
      `SELECT s.id, s.week, s.title, c.name AS course_name, s.status, s.created_at, s.updated_at
       FROM summaries s JOIN courses c ON c.id = s.course_id
       WHERE s.student_id = ? ORDER BY s.id DESC LIMIT 6`,
      user.id
    ).map((row) => ({
      id: row.id,
      week: row.week,
      title: row.title,
      courseName: row.course_name || '',
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));

    return res.json({
      role: 'student',
      stats: { courses: courses.length, uploads, approved, pending, missing: allMissing.length },
      courses,
      recentSummaries,
      missingWeeks: allMissing.slice(0, 12)
    });
  }

  return res.json({ role: user.role, ...staffDashboard() });
}));

export default router;
