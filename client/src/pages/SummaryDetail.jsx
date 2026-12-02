import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight, CalendarClock, CheckCircle2, Download, FileAudio, FileText, FileVideo,
  Paperclip, Pencil, Trash2, X, XCircle
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { fileSize, fmtDateTime, mediaKind, summaryStatusMeta } from '../lib/format.js';
import {
  Avatar, Badge, Button, Card, ConfirmModal, EmptyState, ErrorNote, Field,
  FullLoader, PageHead, SectionTitle, Textarea
} from '../components/ui.jsx';
import UploadSummaryModal from '../components/UploadSummaryModal.jsx';

export default function SummaryDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useFetch(`/summaries/${id}`);

  const [reason, setReason] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewing, setReviewing] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (loading) return <FullLoader label="جارٍ تحميل الملخص..." />;

  const summary = data?.summary;
  const isStudent = user?.role === 'student';
  const backTo = isStudent ? '/student/summaries' : '/admin/approvals';

  if (error || !summary) {
    return (
      <div className="page">
        <EmptyState
          icon={XCircle}
          title="تعذر عرض الملخص"
          text={error || 'قد يكون الملخص محذوفاً أو غير متاح لحسابك.'}
          action={<Link to={backTo} className="btn btn-primary btn-sm"><ArrowRight size={14} /> العودة</Link>}
        />
      </div>
    );
  }

  const status = summaryStatusMeta(summary.status);
  const kind = mediaKind(summary.fileMime, summary.fileName);
  const FileIcon = kind === 'video' ? FileVideo : kind === 'audio' ? FileAudio : FileText;
  const fileUrl = `/api/files/summary/${summary.id}`;

  const review = async (nextStatus) => {
    setReviewError('');
    if (nextStatus === 'rejected' && !reason.trim()) {
      setReviewError('اكتب سبب الرفض قبل المتابعة');
      return;
    }
    setReviewing(nextStatus);
    try {
      const result = await api(`/summaries/${id}/review`, {
        method: 'POST',
        body: {
          status: nextStatus,
          ...(nextStatus === 'rejected' ? { rejectionReason: reason.trim() } : {})
        }
      });
      push(result?.message || (nextStatus === 'approved' ? 'تم اعتماد الملخص' : 'تم رفض الملخص'));
      setReason('');
      await reload({ silent: true });
    } catch (err) {
      setReviewError(err.message);
    } finally {
      setReviewing(null);
    }
  };

  const removeSummary = async () => {
    setDeleting(true);
    try {
      const result = await api(`/summaries/${id}`, { method: 'DELETE' });
      push(result?.message || 'تم حذف الملخص');
      navigate(backTo, { replace: true });
    } catch (err) {
      push(err.message, 'error');
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <PageHead
        eyebrow={summary.courseName}
        title={summary.title}
        subtitle={`الأسبوع ${summary.week} · ${summary.studentName || ''}`}
        actions={(
          <>
            <Link to={backTo} className="btn btn-ghost btn-sm"><ArrowRight size={15} /> العودة</Link>
            {summary.canEdit ? <Button variant="secondary" icon={Pencil} onClick={() => setEditOpen(true)}>تعديل</Button> : null}
            {summary.canDelete ? <Button variant="danger" icon={Trash2} onClick={() => setDeleteOpen(true)}>حذف</Button> : null}
          </>
        )}
      />

      <Card>
        <div className="row between wrap gap-12">
          <div className="row gap-8 wrap">
            <Badge tone={status.tone}>{status.label}</Badge>
            <Badge tone="neutral">الأسبوع {summary.week}</Badge>
          </div>
          <div className="summary-detail-meta" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 11.5, color: 'var(--muted)' }}>
            <span><CalendarClock size={13} /> أضيف {fmtDateTime(summary.createdAt)}</span>
            {summary.updatedAt && summary.updatedAt !== summary.createdAt ? (
              <span><CalendarClock size={13} /> تحديث {fmtDateTime(summary.updatedAt)}</span>
            ) : null}
          </div>
        </div>
      </Card>

      {summary.status === 'rejected' && summary.rejectionReason ? (
        <div className="notice danger">
          <XCircle size={18} />
          <span>تم رفض الملخص. السبب: {summary.rejectionReason}</span>
        </div>
      ) : null}

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', alignItems: 'start' }}>
        <div className="col gap-16">
          {summary.description ? (
            <Card>
              <SectionTitle title="وصف الملخص" subtitle="أهم ما تناوله صاحب الملخص في هذا الأسبوع." />
              <p style={{ marginTop: 12, fontSize: 13, lineHeight: 1.9, color: 'var(--ink-soft)', whiteSpace: 'pre-wrap' }}>
                {summary.description}
              </p>
            </Card>
          ) : null}

          <Card>
            <SectionTitle
              title="ملف الملخص"
              subtitle={kind === 'video' ? 'شاهد فيديو الشرح أو نزّله.' : kind === 'audio' ? 'استمع للتسجيل الصوتي أو نزّله.' : 'افتح الملف أو نزّله للرجوع إليه لاحقاً.'}
            />
            {summary.fileName ? (
              <>
                {kind !== 'file' ? (
                  <div className="summary-media-wrap" style={{ marginTop: 14 }}>
                    {kind === 'video' ? (
                      <video className="summary-media" src={fileUrl} controls preload="metadata" playsInline />
                    ) : (
                      <audio className="summary-media-audio" src={fileUrl} controls preload="metadata" />
                    )}
                  </div>
                ) : null}
                <div className="summary-file" style={{ marginTop: 14 }}>
                  <span className="summary-file-icon"><FileIcon size={20} /></span>
                  <div className="grow">
                    <strong>{summary.fileName}</strong>
                    <small>{kind === 'video' ? 'فيديو شرح' : kind === 'audio' ? 'تسجيل صوتي' : 'ملف'} · {summary.fileSize ? fileSize(summary.fileSize) : 'مرفق'}</small>
                  </div>
                  <a className="btn btn-soft btn-sm" href={fileUrl} target="_blank" rel="noreferrer">
                    <Paperclip size={14} /> فتح
                  </a>
                  <a className="btn btn-ghost btn-sm" href={`${fileUrl}?download=1`}>
                    <Download size={14} /> تنزيل
                  </a>
                </div>
              </>
            ) : (
              <p className="tiny muted" style={{ marginTop: 12 }}>لا يوجد ملف مرفق بهذا الملخص.</p>
            )}
          </Card>
        </div>

        <div className="col gap-16">
          <Card className="course-side-card">
            <div className="row gap-8">
              <Avatar name={summary.studentName} src={summary.studentAvatar} size={40} />
              <div className="grow">
                <div className="small strong">{summary.studentName || 'طالب'}</div>
                <div className="tiny muted">صاحب الملخص</div>
              </div>
            </div>
          </Card>

          {data?.canReview ? (
            <Card className="course-side-card">
              <SectionTitle title="مراجعة الملخص" subtitle="اعتمد الملخص أو ارفضه مع بيان السبب." />
              <Field label="سبب الرفض" hint="مطلوب فقط عند اختيار الرفض">
                <Textarea
                  value={reason}
                  onChange={(event) => { setReason(event.target.value); setReviewError(''); }}
                  placeholder="اكتب سبب الرفض إن وجد..."
                  maxLength={1000}
                  rows={3}
                />
              </Field>
              {reviewError ? <ErrorNote>{reviewError}</ErrorNote> : null}
              <div className="row gap-8 wrap" style={{ marginTop: 12 }}>
                <Button variant="success" icon={CheckCircle2} loading={reviewing === 'approved'} onClick={() => review('approved')}>
                  اعتماد
                </Button>
                <Button variant="danger" icon={X} loading={reviewing === 'rejected'} onClick={() => review('rejected')}>
                  رفض
                </Button>
              </div>
            </Card>
          ) : null}
        </div>
      </div>

      <UploadSummaryModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={() => reload({ silent: true })}
        summary={summary}
      />

      <ConfirmModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={removeSummary}
        loading={deleting}
        title="حذف الملخص"
        message="سيتم حذف هذا الملخص نهائياً. هل تريد المتابعة؟"
        confirmLabel="حذف الملخص"
      />
    </div>
  );
}
