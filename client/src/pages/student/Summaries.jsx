import { useMemo, useState } from 'react';
import { FileText, FileUp, Search, XCircle } from 'lucide-react';
import { useFetch } from '../../hooks/useFetch.js';
import SummaryCard from '../../components/SummaryCard.jsx';
import UploadSummaryModal from '../../components/UploadSummaryModal.jsx';
import {
  Button, EmptyState, FullLoader, PageHead, SearchInput, Select
} from '../../components/ui.jsx';

const STATUSES = [
  { id: 'all', label: 'الكل' },
  { id: 'pending', label: 'بانتظار الاعتماد' },
  { id: 'approved', label: 'معتمدة' },
  { id: 'rejected', label: 'مرفوضة' }
];

export default function Summaries() {
  const [scope, setScope] = useState('mine');
  const [status, setStatus] = useState('all');
  const [courseId, setCourseId] = useState('');
  const [query, setQuery] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);

  const { data, loading, error, reload } = useFetch(scope === 'mine' ? '/summaries/mine' : '/summaries');
  const { data: coursesData } = useFetch('/courses');

  const summaries = data?.summaries || [];
  const joinedCourses = (coursesData?.courses || []).filter((course) => course.joined);

  const visible = useMemo(() => summaries.filter((item) => {
    if (status !== 'all' && item.status !== status) return false;
    if (courseId && item.courseId !== Number(courseId)) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return [item.title, item.courseName, item.description, item.studentName]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(q));
  }), [summaries, status, courseId, query]);

  if (loading) return <FullLoader label="جارٍ تحميل الملخصات..." />;

  const counts = {
    all: summaries.length,
    pending: summaries.filter((item) => item.status === 'pending').length,
    approved: summaries.filter((item) => item.status === 'approved').length,
    rejected: summaries.filter((item) => item.status === 'rejected').length
  };

  const clearedFilters = status === 'all' && !courseId && !query.trim();

  return (
    <div className="page">
      <PageHead
        eyebrow="ملخصات المجموعات"
        title="الملخصات"
        subtitle="ملخص واحد لكل مجموعة في كل أسبوع. تتابع ملخصاتك وحالتها، وتظهر ملخصات زملائك المعتمدة داخل مجموعاتك."
        actions={<Button icon={FileUp} onClick={() => setUploadOpen(true)}>رفع ملخص</Button>}
      />

      <div className="glass card" style={{ padding: 16 }}>
        <div className="row between wrap gap-12">
          <div className="chip-tabs">
            <button className={`chip ${scope === 'mine' ? 'active' : ''}`} onClick={() => setScope('mine')}>ملخصاتي</button>
            <button className={`chip ${scope === 'group' ? 'active' : ''}`} onClick={() => setScope('group')}>ملخصات المجموعات</button>
          </div>
          <div className="chip-tabs">
            {STATUSES.map((item) => (
              <button
                key={item.id}
                className={`chip ${status === item.id ? 'active' : ''}`}
                onClick={() => setStatus(item.id)}
              >
                {item.label} ({counts[item.id]})
              </button>
            ))}
          </div>
        </div>
        <div className="filters" style={{ marginTop: 12 }}>
          <SearchInput value={query} onChange={setQuery} placeholder="ابحث بالعنوان أو المجموعة..." />
          <Select value={courseId} onChange={(event) => setCourseId(event.target.value)}>
            <option value="">كل المجموعات</option>
            {joinedCourses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
          </Select>
        </div>
      </div>

      {error ? (
        <EmptyState icon={XCircle} title="تعذر تحميل الملخصات" text={error} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={clearedFilters ? FileText : Search}
          title={clearedFilters ? 'لا توجد ملخصات بعد' : 'لا توجد نتائج مطابقة'}
          text={clearedFilters
            ? 'ارفع ملخصك الأسبوعي ليظهر هنا مع حالته بعد المراجعة.'
            : 'جرّب تغيير عوامل التصفية أو كلمة البحث.'}
          action={clearedFilters ? <Button icon={FileUp} onClick={() => setUploadOpen(true)}>رفع ملخص</Button> : null}
        />
      ) : (
        <div className="auto-grid-wide">
          {visible.map((item) => (
            <SummaryCard key={item.id} summary={item} href={`/summary/${item.id}`} />
          ))}
        </div>
      )}

      <UploadSummaryModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onSaved={() => reload({ silent: true })}
        courses={joinedCourses}
      />
    </div>
  );
}
