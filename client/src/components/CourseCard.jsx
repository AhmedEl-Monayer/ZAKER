import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, GraduationCap, Users } from 'lucide-react';
import { cn } from './ui.jsx';
import { courseImage } from '../lib/media.js';

export default function CourseCard({ course, href, action, showJoinState = false, compact = false }) {
  const coverImage = courseImage(course);
  return (
    <article className={cn('glass card course-card', compact && 'course-card-compact')}>
      <div className="course-cover" style={coverImage ? { backgroundImage: `url(${coverImage})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
        {!coverImage ? <><span className="cover-orb a" /><span className="cover-orb b" /></> : null}
        <span className="cover-code">{course.code || 'مجموعة'}</span>
        <GraduationCap className="cover-icon" size={22} />
      </div>
      <div className="course-body">
        <div>
          <h3><Link to={href}>{course.name}</Link></h3>
          <div className="course-meta" style={{ marginTop: 5 }}>
            <span><Users size={12} /> {course.studentsCount ?? 0} طالب</span>
            <span><CheckCircle2 size={12} /> {course.approvedCount ?? 0} معتمد</span>
            {!compact ? <span><Clock size={12} /> {course.pendingCount ?? 0} بانتظار</span> : null}
          </div>
        </div>
        {!compact ? <p className="course-desc">{course.description || 'لا يوجد وصف للمجموعة بعد.'}</p> : null}
        <div className="course-foot">
          {action || (
            <Link to={href} className="btn btn-ghost btn-sm">
              {showJoinState && course.joined ? 'فتح المجموعة' : 'عرض'}
              <ArrowLeft size={14} />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
