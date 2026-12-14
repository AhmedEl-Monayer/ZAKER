import { useEffect, useState } from 'react';
import { FileUp, Info } from 'lucide-react';
import { api } from '../lib/api.js';
import { mediaKind } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Button, ErrorNote, Field, FilePicker, Modal, Select } from './ui.jsx';

const WEEKS = Array.from({ length: 15 }, (_, index) => index + 1);
const ACCEPT = '.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.zip,.mp4,.webm,.mov,.m4v,.mkv,.avi,.ogv,.mp3,.wav,.m4a,.aac,.ogg';

export default function UploadSummaryModal({
  open, onClose, onSaved, courses = [], courseId: fixedCourseId, summary = null, defaultWeek = 1
}) {
  const { push } = useToast();
  const { settings } = useAuth();
  const docLimitMb = Number(settings?.maxFileMb) || 20;
  const mediaLimitMb = Number(settings?.maxMediaMb) || 100;
  const [courseId, setCourseId] = useState('');
  const [week, setWeek] = useState(1);
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isEdit = Boolean(summary);
  const lockedCourse = isEdit || Boolean(fixedCourseId);
  const availableCourses = courses || [];
  const currentCourseName = availableCourses.find((course) => String(course.id) === String(courseId))?.name
    || summary?.courseName
    || '';

  useEffect(() => {
    if (!open) return;
    setError('');
    setFile(null);
    if (summary) {
      setCourseId(String(summary.courseId ?? ''));
      setWeek(Number(summary.week) || 1);
      return;
    }
    const presetCourse = fixedCourseId
      ? String(fixedCourseId)
      : (availableCourses.length === 1 ? String(availableCourses[0].id) : '');
    setCourseId(presetCourse);
    setWeek(Number(defaultWeek) || 1);
  }, [open, summary?.id, fixedCourseId, defaultWeek]);

  const submit = async (event) => {
    event?.preventDefault?.();
    setError('');
    if (!courseId) { setError('اختر المادة أولاً'); return; }
    if (!isEdit && !file) { setError('اختر الملف أو الفيديو أو التسجيل الصوتي'); return; }
    if (file) {
      const kind = mediaKind(file.type, file.name);
      const limitMb = kind === 'file' ? docLimitMb : mediaLimitMb;
      if (file.size > limitMb * 1024 * 1024) {
        const label = kind === 'video' ? 'الفيديو' : kind === 'audio' ? 'التسجيل الصوتي' : 'الملف';
        setError(`حجم ${label} أكبر من ${limitMb} ميجابايت`);
        return;
      }
    }

    const data = new FormData();
    data.append('courseId', String(courseId));
    data.append('week', String(week));
    // العنوان بيتولد تلقائياً في الخادم؛ بنرسله فقط لو الأسبوع اتغيّر في التعديل.
    if (isEdit && Number(week) !== Number(summary.week)) {
      data.append('title', `ملخص ${currentCourseName} - الأسبوع ${week}`);
    }
    if (file) data.append('file', file);

    setSaving(true);
    try {
      const result = isEdit
        ? await api(`/summaries/${summary.id}`, { method: 'PATCH', form: data })
        : await api('/summaries', { method: 'POST', form: data });
      push(result?.message || (isEdit ? 'تم تحديث الملخص' : 'تم رفع الملخص'));
      onSaved?.(result?.summary);
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'تعديل الملخص' : 'ارفع ملخصك'}
      subtitle={isEdit ? 'غيّر الأسبوع أو استبدل الملف. سيعود للمراجعة من جديد.' : 'اختر المادة والأسبوع وارفع الملف — لا حاجة إلى عنوان أو وصف.'}
      size="lg"
      footer={(
        <>
          <Button variant="ghost" onClick={onClose}>إلغاء</Button>
          <Button icon={FileUp} loading={saving} onClick={submit}>
            {isEdit ? 'حفظ التعديلات' : 'ارفع الملخص'}
          </Button>
        </>
      )}
    >
      <form onSubmit={submit} className="col gap-14">
        {!lockedCourse && availableCourses.length === 0 ? (
          <div className="notice warning">
            <Info size={17} />
            <span>انضم إلى مادة أولاً من صفحة المجموعات، ثم ارفع ملخصك.</span>
          </div>
        ) : null}

        {!lockedCourse ? (
          <Field label="المادة" required>
            <Select
              value={courseId}
              onChange={(event) => setCourseId(event.target.value)}
              disabled={availableCourses.length === 0}
              required
            >
              <option value="">اختر المادة</option>
              {availableCourses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name} {course.code ? `· ${course.code}` : ''}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <div className="notice">
            <Info size={17} />
            <span>{currentCourseName || 'المادة المحددة'}</span>
          </div>
        )}

        <div>
          <span className="field-label">الأسبوع الذي تم فيه الشرح <em>*</em></span>
          <div className="week-picker" role="group" aria-label="اختيار الأسبوع">
            {WEEKS.map((item) => (
              <button
                key={item}
                type="button"
                className={`week-option ${Number(week) === item ? 'active' : ''}`}
                onClick={() => setWeek(item)}
                aria-pressed={Number(week) === item}
              >
                {item}
              </button>
            ))}
          </div>
          <span className="field-hint">اضغط على رقم الأسبوع الذي يغطيه الملخص أو الفيديو.</span>
        </div>

        <Field
          label={isEdit ? 'استبدال الملف (اختياري)' : 'الملف أو الفيديو أو التسجيل الصوتي'}
          required={!isEdit}
          hint={`PDF أو Word أو صور أو ZIP حتى ${docLimitMb}MB · فيديو أو صوت حتى ${mediaLimitMb}MB`}
        >
          <FilePicker
            file={file}
            onChange={setFile}
            accept={ACCEPT}
            label={isEdit ? 'اختر ملفاً بديلاً إن رغبت' : 'اضغط هنا واختر الملف أو الفيديو أو التسجيل'}
          />
        </Field>

        <div className="notice">
          <FileUp size={17} />
          <span>
            سيُسجَّل تلقائياً باسم: <strong>ملخص {currentCourseName || 'المادة المختارة'} - الأسبوع {week}</strong>.
            وإذا أعدت الرفع لنفس الأسبوع، سيحل الملف الجديد محل القديم ويعود للمراجعة.
          </span>
        </div>

        {error ? <ErrorNote>{error}</ErrorNote> : null}
      </form>
    </Modal>
  );
}
