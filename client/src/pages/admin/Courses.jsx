import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen, CheckCircle2, FolderKanban, Plus, Search, Settings2, ToggleLeft, ToggleRight, Users
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { fmtDate } from '../../lib/format.js';
import { prepareCourseImage } from '../../lib/image.js';
import {
  Badge, Button, EmptyState, Field, FilePicker, FullLoader, Input, Modal, PageHead, SearchInput,
  StatCard, Textarea
} from '../../components/ui.jsx';

const emptyForm = () => ({ name: '', code: '', description: '', image: null });

export default function AdminCourses() {
  const { push } = useToast();
  const { data, loading, error, reload } = useFetch('/admin/courses');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const courses = data?.courses || [];

  const visible = useMemo(() => courses.filter((course) => {
    if (filter === 'active' && !course.isActive) return false;
    if (filter === 'inactive' && course.isActive) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return [course.name, course.code, course.description, course.creatorName]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(q));
  }), [courses, filter, query]);

  const openCreate = () => {
    setForm(emptyForm());
    setCreateOpen(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const body = new FormData();
      body.append('name', form.name);
      body.append('code', form.code);
      body.append('description', form.description);
      if (form.image) body.append('image', form.image);
      const result = await api('/courses', { method: 'POST', form: body });
      push(result.message || 'تم إنشاء المجموعة');
      setCreateOpen(false);
      setForm(emptyForm());
      await reload({ silent: true });
    } catch (err) {
      push(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (course) => {
    setBusyId(course.id);
    try {
      const result = await api(`/courses/${course.id}`, {
        method: 'PATCH',
        body: { isActive: !course.isActive }
      });
      push(result.message || 'تم تحديث حالة المجموعة');
      await reload({ silent: true });
    } catch (err) {
      push(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <FullLoader label="جارٍ تحميل المجموعات..." />;

  const totals = {
    students: courses.reduce((sum, course) => sum + (course.studentsCount || 0), 0),
    approved: courses.reduce((sum, course) => sum + (course.approvedCount || 0), 0)
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="إدارة المجموعات"
        title="مجموعات المواد"
        subtitle="أنشئ مجموعات المواد وشاتاتها، وتابع الطلاب والملخصات المعتمدة والمنشئة لكل مجموعة."
        actions={<Button icon={Plus} onClick={openCreate}>إنشاء مجموعة</Button>}
      />

      <div className="grid grid-4">
        <StatCard icon={FolderKanban} label="المجموعات" value={courses.length} tone="blue" />
        <StatCard icon={BookOpen} label="مجموعات نشطة" value={courses.filter((course) => course.isActive).length} tone="emerald" />
        <StatCard icon={Users} label="إجمالي الطلاب" value={totals.students} tone="teal" />
        <StatCard icon={CheckCircle2} label="ملخصات معتمدة" value={totals.approved} tone="violet" />
      </div>

      {courses.length === 0 ? (
        <div className="notice warning">
          <FolderKanban size={17} />
          <span>أنشئ أول مجموعة لتتمكن من إضافة الطلاب ومتابعة ملخصاتهم الأسبوعية وشات المجموعة.</span>
        </div>
      ) : null}

      <div className="glass card" style={{ padding: 16 }}>
        <div className="row between wrap gap-12">
          <div className="chip-tabs">
            <button className={`chip ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>الكل ({courses.length})</button>
            <button className={`chip ${filter === 'active' ? 'active' : ''}`} onClick={() => setFilter('active')}>نشطة ({courses.filter((course) => course.isActive).length})</button>
            <button className={`chip ${filter === 'inactive' ? 'active' : ''}`} onClick={() => setFilter('inactive')}>متوقفة ({courses.filter((course) => !course.isActive).length})</button>
          </div>
          <SearchInput value={query} onChange={setQuery} placeholder="ابحث باسم المجموعة أو الكود أو المنشئ..." />
        </div>
      </div>

      {error ? (
        <EmptyState icon={FolderKanban} title="تعذر تحميل المجموعات" text={error} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={courses.length === 0 ? FolderKanban : Search}
          title={courses.length === 0 ? 'لا توجد مجموعات بعد' : 'لا توجد مجموعات مطابقة'}
          text={courses.length === 0
            ? 'أنشئ أول مجموعة ليتمكن الطلاب من الانضمام ورفع ملخصاتهم الأسبوعية.'
            : 'جرّب تغيير عامل التصفية أو كلمة البحث.'}
          action={courses.length === 0 ? <Button icon={Plus} onClick={openCreate}>إنشاء مجموعة</Button> : null}
        />
      ) : (
        <div className="glass card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>المجموعة</th>
                  <th>أنشأها</th>
                  <th>الطلاب</th>
                  <th>الملخصات</th>
                  <th>معتمدة</th>
                  <th>قيد المراجعة</th>
                  <th>الحالة</th>
                  <th>تاريخ الإنشاء</th>
                  <th style={{ textAlign: 'end' }}>إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((course) => (
                  <tr key={course.id}>
                    <td>
                      <div className="user-cell">
                        <span className="stat-icon tone-blue" style={{ width: 34, height: 34, borderRadius: 10 }}>
                          <BookOpen size={16} />
                        </span>
                        <div>
                          <strong>{course.name}</strong>
                          <small>{course.code || 'بدون كود'}</small>
                        </div>
                      </div>
                    </td>
                    <td className="small">{course.creatorName || '—'}</td>
                    <td className="small strong">{course.studentsCount || 0}</td>
                    <td className="small strong">{course.summariesCount || 0}</td>
                    <td className="small strong">{course.approvedCount || 0}</td>
                    <td className="small strong">{course.pendingCount || 0}</td>
                    <td>
                      <Badge tone={course.isActive ? 'success' : 'neutral'}>{course.isActive ? 'نشطة' : 'متوقفة'}</Badge>
                    </td>
                    <td className="small">{fmtDate(course.createdAt)}</td>
                    <td>
                      <div className="table-actions">
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={course.isActive ? ToggleRight : ToggleLeft}
                          loading={busyId === course.id}
                          onClick={() => toggleActive(course)}
                        >
                          {course.isActive ? 'إيقاف' : 'تفعيل'}
                        </Button>
                        <Link to={`/admin/courses/${course.id}`} className="btn btn-soft btn-sm">
                          <Settings2 size={14} /> إدارة
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إنشاء مجموعة جديدة"
        subtitle="تُنشأ معها شات المجموعة تلقائياً، ويُسجَّل المطور الحالي كمنشئ لها."
        footer={(
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>إلغاء</Button>
            <Button type="submit" form="create-course-form" loading={saving}>إنشاء المجموعة</Button>
          </>
        )}
      >
        <form id="create-course-form" onSubmit={submit} className="form-grid">
          <Field label="اسم المجموعة" required className="span-2">
            <Input
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="مثال: تحليل الدوائر الكهربية"
              required
              minLength={3}
              maxLength={120}
            />
          </Field>
          <Field label="كود المجموعة">
            <Input
              value={form.code}
              onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))}
              placeholder="EPE 201"
              dir="ltr"
              maxLength={24}
            />
          </Field>
          <Field label="وصف المجموعة" className="span-2">
            <Textarea
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              placeholder="وصف مختصر للمجموعة..."
              rows={3}
              maxLength={3000}
            />
          </Field>
          <Field label="غلاف المجموعة" className="span-2" hint="اختياري · JPG أو PNG أو WEBP حتى 4 ميجابايت.">
            <FilePicker
              file={form.image}
              onChange={(file) => setForm((current) => ({ ...current, image: file }))}
              prepare={prepareCourseImage}
              accept="image/jpeg,image/png,image/webp"
              hint="تُصغّر الصورة تلقائياً لتوفير المساحة"
              label="اختر صورة الغلاف"
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
