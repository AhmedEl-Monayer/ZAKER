import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen, CheckCircle2, Compass, FileText, FileUp, Users
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import UploadSummaryModal from '../../components/UploadSummaryModal.jsx';
import {
  Badge, Card, EmptyState, FullLoader, PageHead, Progress, SectionTitle
} from '../../components/ui.jsx';

const MAX_WEEK = 15;
const MISSING_PREVIEW = 5;

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'صباح الخير';
  return 'مساء الخير';
}

export default function StudentDashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch('/dashboard');
  // null = مغلق، {} = رفع جديد، { courseId, week } = فتح مباشر على أسبوع ناقص
  const [upload, setUpload] = useState(null);
  const [showAllMissing, setShowAllMissing] = useState(false);

  if (loading) return <FullLoader label="جارٍ تجهيز لوحة التحكم..." />;

  if (error || !data) {
    return (
      <div className="page">
        <EmptyState
          icon={BookOpen}
          title="تعذر تحميل لوحة التحكم"
          text={error || 'حدث خطأ غير متوقع، حاول تحديث الصفحة.'}
        />
      </div>
    );
  }

  const stats = data.stats || {};
  const courses = data.courses || [];
  const missingWeeks = data.missingWeeks || [];

  const totalWeeks = (stats.courses || 0) * MAX_WEEK;
  const coveredWeeks = Math.max(0, totalWeeks - (stats.missing || 0));
  const percent = totalWeeks ? Math.round((coveredWeeks / totalWeeks) * 100) : 0;
  const progressTone = !totalWeeks ? 'blue' : percent >= 80 ? 'success' : percent >= 40 ? 'warning' : 'danger';

  const missingPreview = showAllMissing ? missingWeeks : missingWeeks.slice(0, MISSING_PREVIEW);
  const hasMoreMissing = missingWeeks.length > MISSING_PREVIEW;

  return (
    <div className="page">
      <PageHead
        eyebrow="لوحة الطالب"
        title={`${greeting()}، ${user?.fullName?.split(' ')[0] || 'طالب'}`}
        subtitle="ارفع ملخص الأسبوع في خطوة واحدة: اختر الأسبوع والملف، والباقي علينا."
        actions={(
          <>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setUpload({})}>
              <FileUp size={15} /> رفع ملخص
            </button>
            <Link to="/student/summaries" className="btn btn-secondary btn-sm"><FileText size={15} /> ملخصاتي</Link>
          </>
        )}
      />

      <Card className="dashboard-progress">
        <div className="dashboard-progress-head">
          <div>
            <span className="eyebrow">تقدمك في الأسابيع</span>
            <h3>{totalWeeks ? `أنجزت ${coveredWeeks} من ${totalWeeks} أسبوع` : 'ابدأ بمجموعتك الأولى'}</h3>
            <p className="tiny muted">
              {totalWeeks
                ? (stats.missing ? `تبقّى ${stats.missing} أسبوع يمكنك رفعها في أي وقت.` : 'كل الأسابيع مغطّاة — عمل ممتاز!')
                : 'انضم إلى مجموعة مادة وابدأ برفع أول ملخص بسهولة.'}
            </p>
          </div>
          {totalWeeks ? (
            <span className="dashboard-progress-percent">{percent}<small>%</small></span>
          ) : (
            <Link to="/student/courses" className="btn btn-primary btn-sm"><Compass size={14} /> استعراض المجموعات</Link>
          )}
        </div>

        {totalWeeks ? <Progress value={coveredWeeks} max={totalWeeks} tone={progressTone} /> : null}

        <div className="dashboard-progress-stats">
          <span><BookOpen size={14} /> {stats.courses || 0} مجموعة</span>
          <span><CheckCircle2 size={14} /> {stats.approved || 0} معتمد</span>
          {stats.missing
            ? <span className="is-missing"><FileUp size={14} /> {stats.missing} أسبوع ناقص</span>
            : <span><CheckCircle2 size={14} /> لا توجد أسابيع ناقصة</span>}
        </div>
      </Card>

      <div className="grid dashboard-panels">
        <Card>
          <SectionTitle
            title="أسابيع تحتاج ملخصاً"
            subtitle="اضغط على أي أسبوع وارفع ملفه فوراً."
            action={<Link to="/student/summaries" className="btn btn-ghost btn-sm">كل الملخصات</Link>}
          />
          <div className="col gap-8" style={{ marginTop: 14 }}>
            {missingWeeks.length === 0 ? (
              <EmptyState
                compact
                icon={CheckCircle2}
                title="لا توجد أسابيع ناقصة"
                text="أحسنت! أنجزت كل الأسابيع المطلوبة في مجموعاتك."
              />
            ) : missingPreview.map((item) => (
              <button
                type="button"
                key={`${item.courseId}-${item.week}`}
                onClick={() => setUpload({ courseId: item.courseId, week: item.week })}
                className="chat-list-item upload-row"
              >
                <span className="stat-icon tone-amber" style={{ width: 40, height: 40, borderRadius: 12 }}>
                  <FileUp size={18} />
                </span>
                <div className="chat-list-body">
                  <strong>الأسبوع {item.week}</strong>
                  <small>{item.courseName}</small>
                </div>
                <span className="due-chip urgent">ارفع الآن</span>
              </button>
            ))}
            {hasMoreMissing ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm dashboard-more"
                onClick={() => setShowAllMissing((value) => !value)}
              >
                {showAllMissing ? 'عرض أقل' : `عرض المزيد (${Math.max(0, missingWeeks.length - MISSING_PREVIEW)})`}
              </button>
            ) : null}
          </div>
        </Card>

        <Card>
          <SectionTitle
            title="مجموعاتي"
            subtitle="افتح المجموعة لمتابعة ملخصاتها ومحادثاتها."
            action={<Link to="/student/my-courses" className="btn btn-ghost btn-sm">كل المجموعات</Link>}
          />
          <div className="col gap-8" style={{ marginTop: 14 }}>
            {courses.length === 0 ? (
              <EmptyState
                compact
                icon={Compass}
                title="لم تنضم إلى أي مجموعة بعد"
                text="استعرض المجموعات المتاحة وانضم إليها لتبدأ رفع الملخصات."
                action={<Link to="/student/courses" className="btn btn-primary btn-sm"><Compass size={14} /> استعراض المجموعات</Link>}
              />
            ) : courses.slice(0, 4).map((course) => (
              <Link key={course.id} to={`/student/courses/${course.id}`} className="chat-list-item" style={{ textDecoration: 'none', color: 'inherit' }}>
                <span className="stat-icon tone-blue" style={{ width: 40, height: 40, borderRadius: 12 }}>
                  <BookOpen size={18} />
                </span>
                <div className="chat-list-body">
                  <strong>{course.name}</strong>
                  <small>{course.code || 'مجموعة'}</small>
                </div>
                <Badge tone="neutral"><Users size={12} /> {course.studentsCount ?? 0}</Badge>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <UploadSummaryModal
        open={upload !== null}
        onClose={() => setUpload(null)}
        onSaved={() => reload({ silent: true })}
        courses={courses}
        courseId={upload?.courseId}
        defaultWeek={upload?.week || 1}
      />
    </div>
  );
}
