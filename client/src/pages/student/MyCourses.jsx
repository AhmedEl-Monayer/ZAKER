import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Compass, Search } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import CourseCard from '../../components/CourseCard.jsx';
import {
  Button, ConfirmModal, EmptyState, FullLoader, PageHead, SearchInput
} from '../../components/ui.jsx';

export default function MyCourses() {
  const { push } = useToast();
  const { data, loading, error, reload } = useFetch('/courses');
  const [query, setQuery] = useState('');
  const [leaveTarget, setLeaveTarget] = useState(null);
  const [leaving, setLeaving] = useState(false);

  const courses = (data?.courses || []).filter((course) => course.joined);

  const visible = useMemo(() => {
    if (!query.trim()) return courses;
    const q = query.trim().toLowerCase();
    return courses.filter((course) => [course.name, course.code, course.description, course.creatorName]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(q)));
  }, [courses, query]);

  if (loading) return <FullLoader label="جارٍ تحميل مجموعاتك..." />;

  const leave = async () => {
    if (!leaveTarget) return;
    setLeaving(true);
    try {
      const result = await api(`/courses/${leaveTarget.id}/join`, { method: 'DELETE' });
      push(result.message || 'تم إلغاء الانضمام');
      setLeaveTarget(null);
      await reload({ silent: true });
    } catch (err) {
      push(err.message, 'error');
    } finally {
      setLeaving(false);
    }
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="مساحتي الأكاديمية"
        title="مجموعاتي"
        subtitle="كل المجموعات التي انضممت إليها في مكان واحد."
        actions={<Link to="/student/courses" className="btn btn-secondary btn-sm"><Compass size={15} /> المجموعات المتاحة</Link>}
      />

      <div className="glass card" style={{ padding: 16 }}>
        <div className="filters">
          <SearchInput value={query} onChange={setQuery} placeholder="ابحث في مجموعاتك..." />
          <span className="pill"><BookOpen size={13} /> {visible.length} مجموعة</span>
        </div>
      </div>

      {error ? (
        <EmptyState icon={BookOpen} title="تعذر تحميل المجموعات" text={error} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={courses.length === 0 ? Compass : Search}
          title={courses.length === 0 ? 'لم تنضم إلى أي مجموعة بعد' : 'لا توجد مجموعات مطابقة'}
          text={courses.length === 0
            ? 'ابدأ باستعراض المجموعات المتاحة وانضم إلى مجموعاتك.'
            : 'جرّب تغيير كلمة البحث.'}
          action={courses.length === 0 ? <Link to="/student/courses" className="btn btn-primary btn-sm"><Compass size={14} /> استعراض المجموعات</Link> : null}
        />
      ) : (
        <div className="auto-grid">
          {visible.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              href={`/student/courses/${course.id}`}
              compact
              action={(
                <div className="row gap-6">
                  <Link to={`/student/courses/${course.id}`} className="btn btn-soft btn-sm">
                    <BookOpen size={14} /> فتح
                  </Link>
                  <Button size="sm" variant="danger" onClick={() => setLeaveTarget(course)}>إلغاء</Button>
                </div>
              )}
            />
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(leaveTarget)}
        onClose={() => setLeaveTarget(null)}
        onConfirm={leave}
        loading={leaving}
        title="إلغاء الانضمام للمجموعة"
        message={`سيتم إلغاء انضمامك إلى مجموعة ${leaveTarget?.name || ''}. هل تريد المتابعة؟`}
        confirmLabel="إلغاء الانضمام"
      />
    </div>
  );
}
