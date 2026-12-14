import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Compass, Plus, Search } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import CourseCard from '../../components/CourseCard.jsx';
import {
  Button, ConfirmModal, EmptyState, FullLoader, PageHead, SearchInput
} from '../../components/ui.jsx';

export default function AvailableCourses() {
  const { push } = useToast();
  const { data, loading, error, reload } = useFetch('/courses');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [leaveTarget, setLeaveTarget] = useState(null);
  const [leaving, setLeaving] = useState(false);

  const courses = data?.courses || [];

  const visible = useMemo(() => courses.filter((course) => {
    if (filter === 'joined' && !course.joined) return false;
    if (filter === 'available' && course.joined) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return [course.name, course.code, course.description, course.creatorName]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(q));
  }), [courses, filter, query]);

  if (loading) return <FullLoader label="جارٍ تحميل المجموعات..." />;

  const joinedCount = courses.filter((course) => course.joined).length;

  const join = async (course) => {
    setBusyId(course.id);
    try {
      const result = await api(`/courses/${course.id}/join`, { method: 'POST' });
      push(result.message || 'تم الانضمام إلى المجموعة');
      await reload({ silent: true });
    } catch (err) {
      push(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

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
        eyebrow="دليل المجموعات"
        title="المجموعات المتاحة"
        subtitle="مجموعات ينضم إليها الطلاب لرفع ملخصاتهم الأسبوعية والسؤال داخل محادثة المجموعة."
        actions={<Link to="/student/my-courses" className="btn btn-secondary btn-sm"><BookOpen size={15} /> مجموعاتي</Link>}
      />

      <div className="glass card" style={{ padding: 16 }}>
        <div className="row between wrap gap-12">
          <div className="chip-tabs">
            <button className={`chip ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>الكل ({courses.length})</button>
            <button className={`chip ${filter === 'joined' ? 'active' : ''}`} onClick={() => setFilter('joined')}>مشترك بها ({joinedCount})</button>
            <button className={`chip ${filter === 'available' ? 'active' : ''}`} onClick={() => setFilter('available')}>متاحة ({courses.length - joinedCount})</button>
          </div>
          <SearchInput value={query} onChange={setQuery} placeholder="ابحث باسم المجموعة أو المنشئ..." />
        </div>
      </div>

      {error ? (
        <EmptyState icon={BookOpen} title="تعذر تحميل المجموعات" text={error} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Search}
          title="لا توجد مجموعات مطابقة"
          text="جرّب تغيير عوامل التصفية أو كلمة البحث."
        />
      ) : (
        <div className="auto-grid">
          {visible.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              href={`/student/courses/${course.id}`}
              showJoinState
              action={(
                <div className="row gap-6">
                  {course.joined ? (
                    <Link to={`/student/courses/${course.id}`} className="btn btn-soft btn-sm">
                      <BookOpen size={14} /> فتح
                    </Link>
                  ) : null}
                  {course.joined ? (
                    <Button size="sm" variant="danger" onClick={() => setLeaveTarget(course)}>إلغاء</Button>
                  ) : (
                    <Button
                      size="sm"
                      icon={Plus}
                      loading={busyId === course.id}
                      onClick={() => join(course)}
                    >
                      انضمام
                    </Button>
                  )}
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
