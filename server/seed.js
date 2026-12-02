import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { all, get, nowIso, run, setSetting, syncDb } from './db.js';
import { encryptNationalId, hashNationalId, hashPassword } from './security.js';
import { UPLOAD_DIR } from './config.js';

const demo = process.argv.includes('--demo');
const now = nowIso();
const day = 24 * 60 * 60 * 1000;
const fromNow = (ms) => new Date(Date.now() + ms).toISOString();

async function createUser({ username, nationalId, password, role, fullName, phone, completed = 0 }) {
  const existing = get('SELECT * FROM users WHERE lower(username) = lower(?)', username);
  if (existing) return existing;
  const info = run(
    `INSERT INTO users(username, national_id_enc, national_id_hash, password_hash, role, full_name, phone,
      is_active, must_change_password, profile_completed, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?)`,
    username, encryptNationalId(nationalId), hashNationalId(nationalId), await hashPassword(password),
    role, fullName, phone || '', completed, now, now
  );
  return get('SELECT * FROM users WHERE id = ?', Number(info.lastInsertRowid));
}

function makePdf(title) {
  const safe = String(title).replace(/[^\x20-\x7E]/g, '?').replace(/[()\\]/g, '');
  const stream = `BT /F1 16 Tf 50 780 Td (${safe}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj, index) => {
    offsets[index + 1] = pdf.length;
    pdf += `${index + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

function writeDemoPdf(folder, name, title) {
  const filePath = path.join(UPLOAD_DIR, folder, name);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, makePdf(title));
  return { file: name, size: fs.statSync(filePath).size, mime: 'application/pdf' };
}

export async function seedBase() {
  setSetting('platform_name', 'ذاكر');
  setSetting('faculty_name', 'كلية الهندسة');
  setSetting('university_name', 'جامعة المنوفية');
  setSetting('support_email', 'support@zaker.local');
  setSetting('allow_student_leave', '1');

  const dev = await createUser({
    username: process.env.DEVELOPER_USERNAME || 'developer',
    nationalId: process.env.DEVELOPER_NATIONAL_ID || '30001011234567',
    password: process.env.DEVELOPER_PASSWORD || 'Admin@12345',
    role: 'developer',
    fullName: process.env.DEVELOPER_NAME || 'مسؤول المنصة',
    phone: process.env.DEVELOPER_PHONE || '01000000000',
    completed: 1
  });
  console.log(`Developer account ready: ${dev.username}`);
}

export async function seedDemo() {
  if (get("SELECT id FROM users WHERE username = 'admin.zaker'")) {
    console.log('Demo data already exists — skipping.');
    return;
  }

  const adminZaker = await createUser({
    username: 'admin.zaker', nationalId: '31002021234567', password: 'Admin@123', role: 'admin',
    fullName: 'أدمن ذاكر', phone: '01011112222', completed: 1
  });
  const adminSara = await createUser({
    username: 'admin.sara', nationalId: '31003031234567', password: 'Admin@123', role: 'admin',
    fullName: 'سارة عبد الرحمن', phone: '01011113333', completed: 1
  });
  const omar = await createUser({
    username: 'omar', nationalId: '32007071234567', password: 'Student@123', role: 'student',
    fullName: 'عمر خالد', phone: '01133334444', completed: 1
  });
  const sara = await createUser({
    username: 'sara', nationalId: '32008081234567', password: 'Student@123', role: 'student',
    fullName: 'سارة إبراهيم', phone: '01133335555', completed: 1
  });
  const yousef = await createUser({
    username: 'yousef', nationalId: '32009091234567', password: 'Student@123', role: 'student',
    fullName: 'يوسف حسن', phone: '01133336666', completed: 1
  });
  const mariam = await createUser({
    username: 'mariam', nationalId: '32010101234567', password: 'Student@123', role: 'student',
    fullName: 'مريم عادل', phone: '01133337777', completed: 1
  });
  const ziad = await createUser({
    username: 'ziad', nationalId: '32011111234567', password: 'Student@123', role: 'student',
    fullName: 'زياد طارق', phone: '01133338888', completed: 1
  });

  const createCourse = (name, code, description, creatorId) => {
    const info = run(
      `INSERT INTO courses(name, code, description, image, created_by, is_active, created_at, updated_at)
       VALUES(?, ?, ?, ?, ?, 1, ?, ?)`,
      name, code, description, null, creatorId, now, now
    );
    const id = Number(info.lastInsertRowid);
    run("INSERT INTO chats(course_id, write_mode, is_locked, created_at) VALUES(?, 'all', 0, ?)", id, now);
    return get('SELECT * FROM courses WHERE id = ?', id);
  };
  const statics = createCourse('الاستاتيكا', 'CIV201', 'أساسيات الميكانيكا الهندسية وتحليل القوى والمقاطع.', adminZaker.id);
  const fluids = createCourse('ميكانيكا الموائع', 'MEC202', 'خصائص الموائع والسريان والضغط وتطبيقاتها الهندسية.', adminSara.id);
  const math = createCourse('الرياضيات الهندسية', 'MTH101', 'التفاضل والتكامل والمعادلات التفاضلية للتطبيقات الهندسية.', adminZaker.id);

  const join = (courseRow, student) => {
    run('INSERT INTO course_students(course_id, student_id, joined_at) VALUES(?, ?, ?)', courseRow.id, student.id, now);
  };
  [omar, sara, yousef, mariam].forEach((student) => join(statics, student));
  [omar, sara, ziad].forEach((student) => join(fluids, student));
  [mariam, ziad].forEach((student) => join(math, student));

  const generalChat = (courseRow) => get('SELECT * FROM chats WHERE course_id = ?', courseRow.id);
  const staticsChat = generalChat(statics);
  const fluidsChat = generalChat(fluids);
  const mathChat = generalChat(math);

  const message = (chat, sender, body, minutesAgo) => {
    run('INSERT INTO messages(chat_id, sender_id, body, created_at) VALUES(?, ?, ?, ?)', chat.id, sender.id, body, fromNow(-minutesAgo * 60000));
  };
  message(staticsChat, adminZaker, 'أهلاً بكم في مجموعة الاستاتيكا. الملخصات الأسبوعية تُرفع هنا وستظهر بعد الاعتماد.', 3000);
  message(staticsChat, omar, 'هل ملخص الأسبوع الرابع يشمل أمثلة مخطط الجسم الحر؟', 1400);
  message(staticsChat, adminZaker, 'نعم، راجعوا الملخص المعتمد وخبروني إن كان هناك أي جزء غير واضح.', 1200);
  message(fluidsChat, adminSara, 'مرحباً بالجميع. ركزوا على معادلة برنولي وتطبيقاتها هذا الأسبوع.', 2000);
  message(fluidsChat, sara, 'تم رفع ملخص الأسبوع السادس، أرجو مراجعته.', 900);
  message(mathChat, adminZaker, 'ملخصات التفاضل والتكامل متاحة الأسبوع الأول والثاني.', 1800);
  message(mathChat, ziad, 'شكراً، الملخصات واضحة ومفيدة جداً.', 700);

  const addSummary = (courseRow, student, week, status, { reason = '', reviewer = null } = {}) => {
    const pdf = writeDemoPdf(
      'summaries',
      `demo-summary-${courseRow.code}-${student.username}-w${week}.pdf`,
      `Zaker ${courseRow.code} Week ${week}`
    );
    const reviewedAt = status === 'pending' ? null : fromNow(-2 * 60 * 60 * 1000);
    const info = run(
      `INSERT INTO summaries(course_id, student_id, week, title, description, file, file_name, file_size, file_mime,
        status, rejection_reason, reviewed_by, reviewed_at, created_at, updated_at)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      courseRow.id, student.id, week,
      `ملخص ${courseRow.name} - الأسبوع ${week}`,
      `ملخص محاضرات الأسبوع ${week} من مادة ${courseRow.name}.`,
      pdf.file, `ملخص الأسبوع ${week}.pdf`, pdf.size, pdf.mime,
      status, reason, reviewer, reviewedAt, fromNow(-3 * day), reviewedAt || fromNow(-3 * day)
    );
    return get('SELECT * FROM summaries WHERE id = ?', Number(info.lastInsertRowid));
  };

  const omarWeeks = [];
  for (let week = 1; week <= 15; week += 1) {
    const status = week === 4 ? 'rejected' : (week % 5 === 0 ? 'pending' : 'approved');
    omarWeeks.push(addSummary(statics, omar, week, status, {
      reason: status === 'rejected' ? 'الملخص لا يغطي أمثلة مخطط الجسم الحر بالكامل.' : '',
      reviewer: status === 'pending' ? null : adminZaker.id
    }));
  }
  const saraFluids = [1, 2, 3, 4, 5, 6].map((week) => addSummary(fluids, sara, week,
    week === 6 ? 'rejected' : (week === 5 ? 'pending' : 'approved'), {
      reason: week === 6 ? 'أضف تعريف الضغط الهيدروستاتيكي في البداية.' : '',
      reviewer: week === 5 ? null : adminSara.id
    }));
  const ziadMath = [1, 2, 3].map((week) => addSummary(math, ziad, week,
    week === 3 ? 'pending' : 'approved', {
      reviewer: week === 3 ? null : adminZaker.id
    }));
  addSummary(statics, sara, 1, 'pending');
  addSummary(fluids, omar, 2, 'approved', { reviewer: adminSara.id });
  addSummary(math, mariam, 2, 'pending');

  const notify = (userId, type, title, body, link, isRead = 0) => {
    run(
      'INSERT INTO notifications(user_id, type, title, body, link, is_read, created_at) VALUES(?, ?, ?, ?, ?, ?, ?)',
      userId, type, title, body, link, isRead, fromNow(-60 * 60 * 1000)
    );
  };
  notify(adminZaker.id, 'summary_new', 'ملخص جديد بانتظار المراجعة', 'عمر خالد رفع ملخص الأسبوع الخامس للاستاتيكا', '/admin/approvals');
  notify(adminSara.id, 'summary_new', 'ملخص جديد بانتظار المراجعة', 'سارة إبراهيم رفعت ملخص الأسبوع الخامس للموائع', '/admin/approvals');
  notify(omar.id, 'summary_approved', 'تم اعتماد ملخصك', 'ملخص الأسبوع الأول للاستاتيكا متاح الآن لكل الطلاب', `/summary/${omarWeeks[0].id}`);
  notify(omar.id, 'summary_rejected', 'تم رفض ملخصك', 'الملخص لا يغطي أمثلة مخطط الجسم الحر بالكامل', `/summary/${omarWeeks[3].id}`);
  notify(sara.id, 'summary_rejected', 'تم رفع ملخصك للمراجعة', 'ملخص الأسبوع السادس للموائع بانتظار إعادة الرفع', `/summary/${saraFluids[5].id}`);
  notify(ziad.id, 'summary_approved', 'تم اعتماد ملخصك', 'ملخص الأسبوع الثاني للرياضيات متاح الآن', `/summary/${ziadMath[1].id}`);
  notify(sara.id, 'course_join', 'تم اشتراكك في المجموعة', 'أصبح بإمكانك رفع الملخصات والمشاركة في الشات', `/student/courses/${statics.id}`);
  notify(yousef.id, 'message', 'رسالة جديدة في مجموعة الاستاتيكا', 'أدمن ذاكر: راجعوا الملخصات المعتمدة قبل المحاضرة', `/chat/${staticsChat.id}`);

  console.log('Demo data seeded successfully.');
  console.log('Accounts:');
  console.log('  admin.zaker / Admin@123, admin.sara / Admin@123');
  console.log('  omar, sara, yousef, mariam, ziad / Student@123');
  console.log('  developer / DEVELOPER_PASSWORD (default Admin@12345)');
}

const isDirectRun = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  await seedBase();
  if (demo) await seedDemo();
  syncDb();
  console.log('Seed complete.');
}
