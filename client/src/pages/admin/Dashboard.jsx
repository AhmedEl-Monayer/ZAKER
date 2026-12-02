import { Link } from 'react-router-dom';
import {
  ArrowLeft, BookOpen, CheckCircle2, Clock3, FileText, FolderKanban, GraduationCap,
  ShieldCheck, UserPlus, Users, Wrench
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { fmtDateTime, roleLabel, summaryStatusMeta } from '../../lib/format.js';
import {
  Avatar, Badge, EmptyState, FullLoader, PageHead, SectionTitle, StatCard
} from '../../components/ui.jsx';

const ROLE_TONES = { developer: 'accent', admin: 'violet', student: 'success' };

export default function AdminDashboard() {
  const { user } = useAuth();
  const { data, loading, error } = useFetch('/dashboard');

  if (loading) return <FullLoader label="جارٍ تحميل إحصائيات المنصة..." />;

  if (error || !data) {
    return (
      <div className="page">
        <EmptyState icon={ShieldCheck} title="تعذر تحميل لوحة التحكم" text={error || 'حدث خطأ غير متوقع.'} />
      </div>
    );
  }

  const isDeveloper = (user?.role || data.role) === 'developer';
  const stats = data.stats || {};
  const recentUsers = data.recentUsers || [];
  const recentSummaries = data.recentSummaries || [];
  const topCourses = data.topCourses || [];

  return (
    <div className="page">
      <PageHead
        eyebrow="لوحة الإدارة"
        title="إدارة ذاكر"
        subtitle="نظرة شاملة على المجموعات والملخصات الأسبوعية واعتمادها وشاتات المجموعات في مكان واحد."
        actions={(
          isDeveloper ? (
            <>
              <Link to="/admin/users/new" className="btn btn-primary btn-sm"><UserPlus size={15} /> إنشاء مستخدم</Link>
              <Link to="/admin/settings" className="btn btn-secondary btn-sm"><ShieldCheck size={15} /> الإعدادات</Link>
            </>
          ) : (
            <Link to="/admin/approvals" className="btn btn-primary btn-sm"><CheckCircle2 size={15} /> مراجعة الملخصات</Link>
          )
        )}
      />

      <div className="grid grid-4">
        <StatCard icon={Users} label="المستخدمون" value={stats.users} tone="blue" hint={`${stats.admins} أدمن · ${stats.developers} مطور`} />
        <StatCard icon={GraduationCap} label="الطلاب" value={stats.students} tone="teal" hint="حساب طالب" />
        <StatCard icon={ShieldCheck} label="الأدمن" value={stats.admins} tone="violet" hint="يراجعون الملخصات" />
        <StatCard icon={Wrench} label="المطورون" value={stats.developers} tone="accent" hint="ينشئون الحسابات والمجموعات" />
      </div>

      <div className="grid grid-4">
        <StatCard icon={FolderKanban} label="المجموعات" value={stats.courses} tone="blue" hint="مجموعات المواد" />
        <StatCard icon={BookOpen} label="مجموعات نشطة" value={stats.activeCourses} tone="emerald" hint={`من أصل ${stats.courses} مجموعة`} />
        <StatCard icon={FileText} label="الملخصات" value={stats.summaries} tone="violet" hint={`${stats.approved} معتمد`} />
        <StatCard icon={Clock3} label="بانتظار المراجعة" value={stats.pending} tone="amber" hint={`${stats.rejected} مرفوض`} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.65fr) minmax(280px, 0.85fr)', gap: 18, alignItems: 'start' }}>
        <div className="col gap-16">
          <div className="glass card">
            <SectionTitle
              title="أحدث الحسابات"
              subtitle="آخر الحسابات التي أُنشئت على المنصة."
              action={isDeveloper ? (
                <Link to="/admin/users" className="btn btn-ghost btn-sm">إدارة المستخدمين <ArrowLeft size={14} /></Link>
              ) : null}
            />
            <div className="table-wrap" style={{ marginTop: 14 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>المستخدم</th>
                    <th>النوع</th>
                    <th>الرقم القومي</th>
                    <th>الارتباطات</th>
                    <th>تاريخ الإنشاء</th>
                    <th style={{ textAlign: 'end' }}>إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {recentUsers.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="user-cell">
                          <Avatar name={item.fullName} src={item.avatar} size={32} />
                          <div>
                            <strong>{item.fullName}</strong>
                            <small>@{item.username}</small>
                          </div>
                        </div>
                      </td>
                      <td><Badge tone={ROLE_TONES[item.role] || 'neutral'}>{roleLabel(item.role)}</Badge></td>
                      <td className="small">{item.nationalIdMasked || '—'}</td>
                      <td className="small">
                        {item.role === 'admin' ? `${item.summariesCount || 0} ملخصات` : null}
                        {item.role === 'student' ? `${item.enrollmentsCount || 0} اشتراك` : null}
                        {item.role === 'developer' ? '—' : null}
                      </td>
                      <td className="small">{fmtDateTime(item.createdAt)}</td>
                      <td>
                        <div className="table-actions">
                          {isDeveloper ? (
                            <Link to={`/admin/users?q=${encodeURIComponent(item.username)}`} className="btn btn-soft btn-sm">فتح</Link>
                          ) : <span className="muted">—</span>}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {recentUsers.length === 0 ? (
                    <tr><td colSpan={6}><EmptyState compact icon={Users} title="لا توجد حسابات" text="ستظهر هنا الحسابات فور إنشائها." /></td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>

          <div className="glass card">
            <SectionTitle
              title="أحدث الملخصات"
              subtitle="آخر الملخصات الأسبوعية التي رفعها الطلاب في المجموعات."
              action={<Link to="/admin/approvals" className="btn btn-ghost btn-sm">كل الملخصات <ArrowLeft size={14} /></Link>}
            />
            <div className="table-wrap" style={{ marginTop: 14 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>الطالب</th>
                    <th>الأسبوع</th>
                    <th>العنوان</th>
                    <th>المجموعة</th>
                    <th>الحالة</th>
                    <th>التاريخ</th>
                    <th style={{ textAlign: 'end' }}>إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSummaries.map((item) => {
                    const meta = summaryStatusMeta(item.status);
                    return (
                      <tr key={item.id}>
                        <td>
                          <div className="user-cell">
                            <Avatar name={item.studentName} size={30} />
                            <strong className="small">{item.studentName || '—'}</strong>
                          </div>
                        </td>
                        <td className="small">{item.week ? `الأسبوع ${item.week}` : '—'}</td>
                        <td className="small">{item.title || '—'}</td>
                        <td className="small">{item.courseName || '—'}</td>
                        <td><Badge tone={meta.tone}>{meta.label}</Badge></td>
                        <td className="small">{fmtDateTime(item.updatedAt || item.createdAt)}</td>
                        <td>
                          <div className="table-actions">
                            <Link to={`/summary/${item.id}`} className="btn btn-soft btn-sm">تفاصيل</Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {recentSummaries.length === 0 ? (
                    <tr><td colSpan={7}><EmptyState compact icon={FileText} title="لا توجد ملخصات" text="ستظهر هنا الملخصات الأسبوعية فور رفعها في المجموعات." /></td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col gap-16">
          <div className="glass card">
            <SectionTitle title="المجموعات الأكثر نشاطاً" subtitle="أعلى المجموعات بعدد الطلاب والملخصات المعتمدة." />
            <div className="col gap-8" style={{ marginTop: 12 }}>
              {topCourses.map((course) => (
                <Link key={course.id} to={`/admin/courses/${course.id}`} className="chat-list-item" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <span className="stat-icon tone-blue" style={{ width: 38, height: 38, borderRadius: 11 }}>
                    <BookOpen size={17} />
                  </span>
                  <div className="chat-list-body">
                    <strong>{course.name}</strong>
                    <small>
                      {course.code || 'بدون كود'} · {course.studentsCount} طالب · {course.approvedCount} معتمد / {course.pendingCount} بانتظار المراجعة
                    </small>
                  </div>
                  <ArrowLeft size={14} className="muted" />
                </Link>
              ))}
              {topCourses.length === 0 ? (
                <EmptyState compact icon={BookOpen} title="لا توجد مجموعات" text="ستظهر المجموعات هنا بعد إنشائها." />
              ) : null}
            </div>
          </div>

          <div className="glass card">
            <SectionTitle title="اختصارات الإدارة" />
            <div className="col gap-8" style={{ marginTop: 12 }}>
              <Link to="/admin/approvals" className="btn btn-soft btn-sm" style={{ justifyContent: 'space-between' }}>
                <span><CheckCircle2 size={15} /> مراجعة الملخصات</span><ArrowLeft size={14} />
              </Link>
              {isDeveloper ? (
                <>
                  <Link to="/admin/users/new" className="btn btn-soft btn-sm" style={{ justifyContent: 'space-between' }}>
                    <span><UserPlus size={15} /> إنشاء مستخدم جديد</span><ArrowLeft size={14} />
                  </Link>
                  <Link to="/admin/users" className="btn btn-soft btn-sm" style={{ justifyContent: 'space-between' }}>
                    <span><Users size={15} /> إدارة المستخدمين</span><ArrowLeft size={14} />
                  </Link>
                  <Link to="/admin/courses" className="btn btn-soft btn-sm" style={{ justifyContent: 'space-between' }}>
                    <span><FolderKanban size={15} /> إدارة المجموعات</span><ArrowLeft size={14} />
                  </Link>
                  <Link to="/admin/roles" className="btn btn-soft btn-sm" style={{ justifyContent: 'space-between' }}>
                    <span><ShieldCheck size={15} /> الصلاحيات</span><ArrowLeft size={14} />
                  </Link>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
