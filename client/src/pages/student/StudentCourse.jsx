import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BookOpen, CalendarClock, CheckCircle2, FileText, FileUp, GraduationCap,
  LayoutDashboard, MessagesSquare, Phone, ShieldCheck, Users, XCircle
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { fmtDate } from '../../lib/format.js';
import { courseImage } from '../../lib/media.js';
import {
  Button, Card, ConfirmModal, EmptyState, FullLoader, InfoRow,
  SectionTitle, Tabs
} from '../../components/ui.jsx';
import SummaryCard from '../../components/SummaryCard.jsx';
import UploadSummaryModal from '../../components/UploadSummaryModal.jsx';
import ChatPanel from '../../components/ChatPanel.jsx';

const WEEKS = Array.from({ length: 15 }, (_, index) => index + 1);

export default function StudentCourse() {
  const { id, tab: tabParam } = useParams();
  const navigate = useNavigate();
  const { push } = useToast();
  const { data, loading, error, reload } = useFetch(`/courses/${id}`);
  const { data: summariesData, reload: reloadSummaries } = useFetch(`/summaries?courseId=${id}`);
  const { data: coverageData, reload: reloadCoverage } = useFetch(`/summaries/coverage?courseId=${id}`);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadWeek, setUploadWeek] = useState(1);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const course = data?.course;
  const summaries = summariesData?.summaries || [];
  const coverage = coverageData?.coverage || [];

  const firstMissingWeek = WEEKS.find((week) => !coverage.find((item) => Number(item.week) === week)?.covered) || 1;
  const openUpload = (week = firstMissingWeek) => {
    setUploadWeek(week);
    setUploadOpen(true);
  };

  const tabs = [
    { id: 'overview', label: 'نظرة عامة', icon: LayoutDashboard },
    { id: 'summaries', label: 'الملخصات', icon: FileText, badge: summaries.length || undefined },
    { id: 'chat', label: 'محادثة المجموعة', icon: MessagesSquare }
  ];

  const currentTab = tabs.some((tab) => tab.id === tabParam) ? tabParam : 'overview';
  const goTab = (next) => navigate(`/student/courses/${id}/${next}`);

  if (loading) return <FullLoader label="جارٍ تحميل المجموعة..." />;

  if (error || !course) {
    return (
      <div className="page">
        <EmptyState
          icon={BookOpen}
          title="تعذر فتح المجموعة"
          text={error || 'قد تكون المجموعة غير متاحة لحسابك أو تم إلغاء انضمامك.'}
          action={<Link to="/student/courses" className="btn btn-primary btn-sm">العودة للمجموعات</Link>}
        />
      </div>
    );
  }

  const heroImage = courseImage(course);

  const reloadAll = async () => {
    await Promise.all([
      reload({ silent: true }),
      reloadSummaries({ silent: true }),
      reloadCoverage({ silent: true })
    ]);
  };

  const leaveCourse = async () => {
    setLeaving(true);
    try {
      const result = await api(`/courses/${id}/join`, { method: 'DELETE' });
      push(result.message || 'تم إلغاء الانضمام للمجموعة');
      navigate('/student/my-courses', { replace: true });
    } catch (err) {
      push(err.message, 'error');
      setLeaving(false);
    }
  };

  return (
    <div className="page">
      <div
        className={`course-hero ${heroImage ? 'has-image' : ''}`}
        style={heroImage ? { backgroundImage: `url(${heroImage})` } : undefined}
      >
        {heroImage ? <span className="hero-shade" /> : null}
        <span className="hero-code">{course.code || 'مجموعة'}</span>
        <h2>{course.name}</h2>
        <p>{course.description || 'لا يوجد وصف لهذه المجموعة بعد.'}</p>
        <div className="hero-meta">
          <span><GraduationCap size={14} /> {course.creatorName || '—'}</span>
          <span><Users size={14} /> {course.studentsCount ?? 0} طالب</span>
          <span><CheckCircle2 size={14} /> {course.approvedCount ?? 0} معتمد</span>
        </div>
        <div className="hero-actions">
          <Button variant="secondary" size="sm" icon={MessagesSquare} onClick={() => goTab('chat')}>المحادثة العامة</Button>
          <Button variant="secondary" size="sm" icon={XCircle} onClick={() => setLeaveOpen(true)}>إلغاء الاشتراك</Button>
        </div>
      </div>

      <div className="course-tabs-row">
        <Tabs tabs={tabs} value={currentTab} onChange={goTab} />
        <Link to="/student/my-courses" className="btn btn-ghost btn-sm"><BookOpen size={14} /> كل مجموعاتي</Link>
      </div>

      {currentTab === 'overview' ? (
        <div className="tab-panel col gap-16">
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', alignItems: 'start' }}>
            <Card>
              <SectionTitle title="عن المجموعة" />
              <p style={{ marginTop: 12, fontSize: 13, lineHeight: 1.9, color: 'var(--ink-soft)', whiteSpace: 'pre-wrap' }}>
                {course.description || 'لا يوجد وصف إضافي لهذه المجموعة.'}
              </p>
              <div className="notice" style={{ marginTop: 16 }}>
                <ShieldCheck size={17} />
                <span>الملخصات المعتمدة تظهر لكل الأعضاء. إذا كان هناك أسبوع ناقص، ارفعه من تبويب الملخصات أو اسأل زملاءك في المحادثة.</span>
              </div>
            </Card>

            <div className="col gap-16">
              <Card className="course-side-card">
                <h3>بيانات المجموعة</h3>
                {course.creatorPhone ? <InfoRow icon={Phone} label="هاتف المنشئ" value={course.creatorPhone} /> : null}
                <InfoRow icon={BookOpen} label="كود المجموعة" value={course.code || '—'} />
                <InfoRow icon={CalendarClock} label="تاريخ الإنشاء" value={fmtDate(course.createdAt)} />
                <InfoRow icon={ShieldCheck} label="يمكنك المغادرة" value={course.permissions?.canLeave ? 'نعم' : 'لا'} />
              </Card>
            </div>
          </div>
        </div>
      ) : null}

      {currentTab === 'summaries' ? (
        <div className="tab-panel col gap-16">
          <SectionTitle
            title="ملخصات المجموعة"
            subtitle="ملخص واحد لكل أسبوع من 1 إلى 15. الملخصات المعتمدة تظهر للجميع."
            action={<Button icon={FileUp} onClick={() => openUpload()}>رفع ملخص</Button>}
          />

          <Card>
            <div className="row between wrap gap-8" style={{ marginBottom: 10 }}>
              <h3 style={{ fontSize: 14, fontWeight: 800 }}>تغطية الأسابيع</h3>
              <span className="tiny muted">اضغط على أي أسبوع ناقص لرفع ملخصه مباشرة</span>
            </div>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(84px, 1fr))', gap: 8 }}>
              {WEEKS.map((week) => {
                const cell = coverage.find((item) => Number(item.week) === week);
                const covered = Boolean(cell?.covered);
                const content = (
                  <>
                    <strong style={{ fontSize: 12 }}>الأسبوع {week}</strong>
                    <span className="tiny strong" style={{ color: covered ? '#047857' : '#be123c' }}>
                      {covered ? 'مغطّى ✓' : 'ناقص'}
                    </span>
                  </>
                );
                return covered ? (
                  <div
                    key={week}
                    className="pill"
                    style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2, lineHeight: 1.4 }}
                  >
                    {content}
                  </div>
                ) : (
                  <button
                    type="button"
                    key={week}
                    onClick={() => openUpload(week)}
                    className="pill upload-row"
                    title={`ارفع ملخص الأسبوع ${week}`}
                    style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2, lineHeight: 1.4 }}
                  >
                    {content}
                  </button>
                );
              })}
            </div>
          </Card>

          {summaries.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="لا توجد ملخصات بعد"
              text="كن أول من يرفع ملخصاً لهذه المجموعة."
              action={<Button icon={FileUp} onClick={() => openUpload()}>رفع ملخص</Button>}
            />
          ) : (
            <div className="auto-grid-wide">
              {summaries.map((item) => (
                <SummaryCard
                  key={item.id}
                  summary={item}
                  href={`/summary/${item.id}`}
                  showCourse={false}
                  action={<Link to={`/summary/${item.id}`} className="btn btn-ghost btn-sm"><FileText size={14} /> فتح</Link>}
                />
              ))}
            </div>
          )}
        </div>
      ) : null}

      {currentTab === 'chat' ? (
        <div className="tab-panel">
          {course.generalChat ? (
            <ChatPanel chatId={course.generalChat.id} />
          ) : (
            <EmptyState icon={MessagesSquare} title="لا توجد محادثة عامة" text="لم تُنشأ محادثة عامة لهذه المجموعة بعد." />
          )}
        </div>
      ) : null}

      <UploadSummaryModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onSaved={reloadAll}
        courses={course ? [{ id: course.id, name: course.name }] : []}
        courseId={Number(id)}
        defaultWeek={uploadWeek}
      />

      <ConfirmModal
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        onConfirm={leaveCourse}
        loading={leaving}
        title="إلغاء الانضمام للمجموعة"
        message={`سيتم إلغاء انضمامك إلى مجموعة ${course.name}. هل تريد المتابعة؟`}
        confirmLabel="إلغاء الانضمام"
      />
    </div>
  );
}
