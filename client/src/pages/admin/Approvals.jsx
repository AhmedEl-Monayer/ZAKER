import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, CheckCircle2, Clock3, Download, FileText, Search, ShieldCheck, XCircle
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { fileSize, fmtDateTime, summaryStatusMeta } from '../../lib/format.js';
import {
  Avatar, Badge, Button, ConfirmModal, EmptyState, Field, FullLoader, Modal, PageHead,
  SearchInput, Select, StatCard, Textarea
} from '../../components/ui.jsx';

const emptyReason = () => '';

export default function AdminApprovals() {
  const { push } = useToast();
  const { data, loading, error, reload } = useFetch('/summaries');
  const { data: coursesData } = useFetch('/courses');
  const params = new URLSearchParams(window.location.search);
  const [status, setStatus] = useState(params.get('status') || 'pending');
  const [courseId, setCourseId] = useState(params.get('course') || '');
  const [query, setQuery] = useState('');
  const [approveTarget, setApproveTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState(emptyReason);
  const [busyId, setBusyId] = useState(null);

  const summaries = data?.summaries || [];
  const courses = coursesData?.courses || [];

  const counts = {
    pending: summaries.filter((item) => item.status === 'pending').length,
    approved: summaries.filter((item) => item.status === 'approved').length,
    rejected: summaries.filter((item) => item.status === 'rejected').length,
    all: summaries.length
  };

  const visible = useMemo(() => summaries.filter((item) => {
    if (status !== 'all' && item.status !== status) return false;
    if (courseId && String(item.courseId) !== String(courseId)) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return [item.title, item.studentName, item.courseName, item.courseCode]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(q));
  }), [summaries, status, courseId, query]);

  const review = async (summary, nextStatus, reason = '') => {
    if (!summary) return;
    setBusyId(summary.id);
    try {
      const body = nextStatus === 'rejected'
        ? { status: nextStatus, rejectionReason: reason.trim() }
        : { status: nextStatus };
      const result = await api(`/summaries/${summary.id}/review`, { method: 'POST', body });
      push(result.message || (nextStatus === 'approved' ? 'تم اعتماد الملخص' : 'تم رفض الملخص'));
      setApproveTarget(null);
      setRejectTarget(null);
      setRejectionReason(emptyReason());
      await reload({ silent: true });
    } catch (err) {
      push(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openReject = (summary) => {
    setRejectionReason(emptyReason());
    setRejectTarget(summary);
  };

  if (loading) return <FullLoader label="جارٍ تحميل الملخصات..." />;

  return (
    <div className="page">
      <PageHead
        eyebrow="إشراف المجموعات"
        title="مراجعة الملخصات"
        subtitle="اعتماد الملخص يجعله مرئياً لكل طلاب المجموعة، والرفض يُرسل إشعاراً للطالب مع بيان السبب."
        actions={(
          <Link to="/admin" className="btn btn-secondary btn-sm"><ArrowLeft size={15} /> لوحة الإدارة</Link>
        )}
      />

      <div className="grid grid-4">
        <StatCard icon={Clock3} label="بانتظار المراجعة" value={counts.pending} tone="amber" hint="تحتاج إلى قرار" />
        <StatCard icon={CheckCircle2} label="معتمدة" value={counts.approved} tone="emerald" hint="مرئية للطلاب" />
        <StatCard icon={XCircle} label="مرفوضة" value={counts.rejected} tone="rose" hint="مع بيان السبب" />
        <StatCard icon={FileText} label="كل الملخصات" value={counts.all} tone="blue" hint="عبر كل المجموعات" />
      </div>

      <div className="glass card" style={{ padding: 16 }}>
        <div className="row between wrap gap-12">
          <div className="chip-tabs">
            <button className={`chip ${status === 'pending' ? 'active' : ''}`} onClick={() => setStatus('pending')}>قيد المراجعة ({counts.pending})</button>
            <button className={`chip ${status === 'approved' ? 'active' : ''}`} onClick={() => setStatus('approved')}>معتمدة ({counts.approved})</button>
            <button className={`chip ${status === 'rejected' ? 'active' : ''}`} onClick={() => setStatus('rejected')}>مرفوضة ({counts.rejected})</button>
            <button className={`chip ${status === 'all' ? 'active' : ''}`} onClick={() => setStatus('all')}>الكل ({counts.all})</button>
          </div>
          <div className="filters">
            <SearchInput value={query} onChange={setQuery} placeholder="ابحث بالعنوان أو الطالب أو المجموعة..." />
            <Select value={courseId} onChange={(event) => setCourseId(event.target.value)}>
              <option value="">كل المجموعات</option>
              {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
            </Select>
          </div>
        </div>
      </div>

      {error ? (
        <EmptyState icon={ShieldCheck} title="تعذر تحميل الملخصات" text={error} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={status === 'pending' ? FileText : Search}
          title={status === 'pending' ? 'لا توجد ملخصات بانتظار المراجعة' : 'لا توجد ملخصات مطابقة'}
          text={summaries.length === 0
            ? 'ستظهر هنا ملخصات الطلاب الأسبوعية فور رفعها.'
            : 'جرّب تغيير عامل التصفية أو كلمة البحث.'}
        />
      ) : (
        <div className="glass card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>الطالب</th>
                  <th>المجموعة</th>
                  <th>الأسبوع</th>
                  <th>العنوان</th>
                  <th>الملف</th>
                  <th>الحالة</th>
                  <th>التاريخ</th>
                  <th style={{ textAlign: 'end' }}>إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((summary) => {
                  const meta = summaryStatusMeta(summary.status);
                  const canReview = summary.canReview !== false && summary.status === 'pending';
                  return (
                    <tr key={summary.id}>
                      <td>
                        <div className="user-cell">
                          <Avatar name={summary.studentName} src={summary.studentAvatar} size={30} />
                          <strong className="small">{summary.studentName || '—'}</strong>
                        </div>
                      </td>
                      <td className="small">
                        <strong>{summary.courseName || '—'}</strong>
                        <small className="muted">{summary.courseCode || ''}</small>
                      </td>
                      <td className="small">{summary.week ? `الأسبوع ${summary.week}` : '—'}</td>
                      <td className="small">{summary.title || '—'}</td>
                      <td>
                        <a
                          href={`/api/files/summary/${summary.id}?download=1`}
                          className="btn btn-soft btn-sm"
                          title={summary.fileName || 'تنزيل الملخص'}
                        >
                          <Download size={13} /> تنزيل
                        </a>
                        <small className="muted" style={{ display: 'block', marginTop: 3 }}>
                          {summary.fileName ? `${summary.fileName} · ${fileSize(summary.fileSize)}` : 'لا يوجد ملف'}
                        </small>
                      </td>
                      <td>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        {summary.status === 'rejected' && summary.rejectionReason ? (
                          <small className="muted" style={{ display: 'block', marginTop: 4 }}>{summary.rejectionReason}</small>
                        ) : null}
                      </td>
                      <td className="small">{fmtDateTime(summary.createdAt)}</td>
                      <td>
                        <div className="table-actions">
                          <Link to={`/summary/${summary.id}`} className="btn btn-soft btn-sm">
                            <Search size={13} /> تفاصيل
                          </Link>
                          {canReview ? (
                            <>
                              <Button
                                size="sm"
                                variant="success"
                                icon={CheckCircle2}
                                loading={busyId === summary.id}
                                onClick={() => setApproveTarget(summary)}
                              >
                                اعتماد
                              </Button>
                              <Button size="sm" variant="danger" icon={XCircle} onClick={() => openReject(summary)}>
                                رفض
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        onConfirm={() => review(approveTarget, 'approved')}
        loading={busyId === approveTarget?.id}
        tone="primary"
        title="اعتماد الملخص"
        message={`سيصبح ملخص ${approveTarget?.studentName || 'الطالب'} (${approveTarget?.title || ''}) مرئياً لكل طلاب المجموعة. هل تريد المتابعة؟`}
        confirmLabel="اعتماد"
      />

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="رفض الملخص"
        subtitle={rejectTarget ? `${rejectTarget.studentName || ''} · ${rejectTarget.title || ''}` : ''}
        size="sm"
        footer={(
          <>
            <Button variant="ghost" onClick={() => setRejectTarget(null)}>إلغاء</Button>
            <Button
              variant="danger-solid"
              loading={busyId === rejectTarget?.id}
              disabled={!rejectionReason.trim()}
              onClick={() => review(rejectTarget, 'rejected', rejectionReason)}
            >
              تأكيد الرفض
            </Button>
          </>
        )}
      >
        <div className="col gap-12">
          <div className="notice warning">
            <XCircle size={17} />
            <span>سيُرسل إشعار للطالب يتضمن سبب الرفض، وسيظل الملخص غير مرئي لبقية الطلاب.</span>
          </div>
          <Field label="سبب الرفض" required hint="اكتب سبباً واضحاً يفهمه الطالب، مثل نقص الصفحات أو عدم وضوح الملف.">
            <Textarea
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              placeholder="اكتب سبب رفض الملخص..."
              required
              rows={4}
              maxLength={1000}
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
