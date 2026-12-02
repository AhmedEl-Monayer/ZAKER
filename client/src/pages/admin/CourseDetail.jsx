import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft, BookOpen, CheckCircle2, Clock3, FileText, MessagesSquare,
  Trash2, UserMinus, Users
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { fmtDate, fmtDateTime, summaryStatusMeta } from '../../lib/format.js';
import {
  Avatar, Badge, Button, Card, ConfirmModal, EmptyState, FullLoader,
  PageHead, SectionTitle, StatCard
} from '../../components/ui.jsx';

export default function AdminCourseDetail() {
  const { id } = useParams();
  const { push } = useToast();
  const { data, loading, error, reload } = useFetch(`/courses/${id}`);
  const { data: studentsData, reload: reloadStudents } = useFetch(`/courses/${id}/students`);
  const { data: summariesData, reload: reloadSummaries } = useFetch(`/summaries?courseId=${id}`);
  const { data: coverageData } = useFetch(`/summaries/coverage?courseId=${id}`);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  if (loading) return <FullLoader label="جارٍ تحميل بيانات المجموعة..." />;

  const course = data?.course;
  if (error || !course) {
    return (
      <div className="page">
        <EmptyState
          icon={BookOpen}
          title="تعذر عرض المجموعة"
          text={error || 'قد تكون المجموعة محذوفة أو غير متاحة لحسابك.'}
          action={<Link to="/admin/courses" className="btn btn-primary btn-sm"><ArrowLeft size={14} /> كل المجموعات</Link>}
        />
      </div>
    );
  }

  const students = studentsData?.students || [];
  const summaries = summariesData?.summaries || [];
  const coverage = coverageData?.coverage || [];
  const statusCounts = {
    approved: summaries.filter((item) => item.status === 'approved').length,
    pending: summaries.filter((item) => item.status === 'pending').length,
    rejected: summaries.filter((item) => item.status === 'rejected').length
  };

  const removeStudent = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const result = await api(`/courses/${id}/students/${removeTarget.id}`, { method: 'DELETE' });
      push(result.message || 'تمت إزالة الطالب من المجموعة');
      setRemoveTarget(null);
      await Promise.all([reload({ silent: true }), reloadStudents({ silent: true })]);
    } catch (err) {
      push(err.message, 'error');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="إدارة المجموعات"
        title={course.name}
        subtitle={`${course.code || 'بدون كود'} · أنشأها ${course.creatorName || '—'}`}
        actions={(
          <>
            <Link to="/admin/courses" className="btn btn-ghost btn-sm"><ArrowLeft size={15} /> كل المجموعات</Link>
            {course.generalChat ? (
              <Link to={`/chat/${course.generalChat.id}`} className="btn btn-primary btn-sm">
                <MessagesSquare size={15} /> شات المجموعة
              </Link>
            ) : null}
          </>
        )}
      />

      <div className="grid grid-4">
        <StatCard icon={Users} label="الطلاب" value={course.studentsCount} tone="blue" hint="أعضاء المجموعة" />
        <StatCard icon={FileText} label="الملخصات" value={course.summariesCount} tone="violet" hint={`${statusCounts.approved} معتمد`} />
        <StatCard icon={Clock3} label="بانتظار المراجعة" value={statusCounts.pending} tone="amber" hint={`${statusCounts.rejected} مرفوض`} />
        <StatCard icon={BookOpen} label="الحالة" value={course.isActive ? 'نشطة' : 'موقوفة'} tone={course.isActive ? 'emerald' : 'rose'} hint={`أُنشئت ${fmtDate(course.createdAt)}`} />
      </div>

      <Card>
        <SectionTitle title="عن المجموعة" subtitle="البيانات الأساسية والشات الخاص بها." />
        <div className="summary-detail-meta" style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 12, fontSize: 12 }}>
          <span><BookOpen size={14} /> {course.name}</span>
          <span><Users size={14} /> {course.creatorName || '—'}</span>
          {course.creatorPhone ? <span dir="ltr">{course.creatorPhone}</span> : null}
          <span><Clock3 size={14} /> تحديث {fmtDateTime(course.updatedAt)}</span>
        </div>
        {course.description ? (
          <p style={{ marginTop: 12, fontSize: 12.5, lineHeight: 1.9, color: 'var(--ink-soft)', whiteSpace: 'pre-wrap' }}>
            {course.description}
          </p>
        ) : null}
      </Card>

      <Card>
        <SectionTitle title="تغطية الأسابيع" subtitle="عدد الملخصات المعتمدة والناقصة لكل أسبوع من 1 إلى 15." />
        <div className="week-grid" style={{ marginTop: 14 }}>
          {coverage.map((item) => (
            <div key={item.week} className={`week-chip ${item.covered ? 'covered' : 'missing'}`}>
              <span>الأسبوع {item.week}</span>
              <span>{item.approved}/{coverageData?.totalStudents || 0}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', alignItems: 'start' }}>
        <Card>
          <SectionTitle title="الطلاب" subtitle="أعضاء المجموعة وعدد ملخصاتهم." />
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>الطالب</th>
                  <th>ملخصاته</th>
                  <th>معتمدة</th>
                  <th style={{ textAlign: 'end' }}>إجراء</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => (
                  <tr key={student.id}>
                    <td>
                      <div className="user-cell">
                        <Avatar name={student.fullName} src={student.avatar} size={30} />
                        <div>
                          <strong>{student.fullName}</strong>
                          <small>@{student.username}</small>
                        </div>
                      </div>
                    </td>
                    <td className="small">{student.summariesCount}</td>
                    <td className="small">{student.approvedCount}</td>
                    <td>
                      <div className="table-actions">
                        <Button size="sm" variant="ghost" icon={UserMinus} onClick={() => setRemoveTarget(student)} aria-label={`إزالة ${student.fullName}`} />
                      </div>
                    </td>
                  </tr>
                ))}
                {students.length === 0 ? (
                  <tr><td colSpan={4}><EmptyState compact icon={Users} title="لا يوجد طلاب" text="لم ينضم أي طالب إلى هذه المجموعة بعد." /></td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <SectionTitle
            title="ملخصات المجموعة"
            subtitle="كل الملخصات المرفوعة في هذه المجموعة."
            action={<Link to={`/admin/approvals?course=${id}`} className="btn btn-ghost btn-sm">المراجعة <ArrowLeft size={14} /></Link>}
          />
          <div className="col gap-8" style={{ marginTop: 12 }}>
            {summaries.map((summary) => {
              const meta = summaryStatusMeta(summary.status);
              return (
                <Link key={summary.id} to={`/summary/${summary.id}`} className="chat-list-item" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <span className="stat-icon tone-violet" style={{ width: 36, height: 36, borderRadius: 10 }}><FileText size={16} /></span>
                  <div className="chat-list-body">
                    <div className="row gap-6 wrap">
                      <strong className="small">{summary.title}</strong>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                    <small>{summary.studentName || '—'} · الأسبوع {summary.week} · {fmtDateTime(summary.updatedAt || summary.createdAt)}</small>
                  </div>
                </Link>
              );
            })}
            {summaries.length === 0 ? (
              <EmptyState compact icon={FileText} title="لا توجد ملخصات" text="ستظهر ملخصات الطلاب هنا فور رفعها." />
            ) : null}
          </div>
        </Card>
      </div>

      <ConfirmModal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={removeStudent}
        loading={removing}
        title="إزالة الطالب من المجموعة"
        message={`سيتم إخراج ${removeTarget?.fullName || 'الطالب'} من هذه المجموعة وفقدان الوصول إلى ملخصاتها وشاتها. هل تريد المتابعة؟`}
        confirmLabel="إزالة الطالب"
      />
    </div>
  );
}
