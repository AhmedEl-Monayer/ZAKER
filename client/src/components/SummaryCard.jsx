import { Link } from 'react-router-dom';
import { AlertCircle, CalendarClock, FileAudio, FileText, FileVideo, GraduationCap, Paperclip, UserRound } from 'lucide-react';
import { Badge } from './ui.jsx';
import { fileSize, fmtDate, mediaKind, summaryStatusMeta } from '../lib/format.js';

export default function SummaryCard({ summary, href = `/summary/${summary.id}`, action, showCourse = true }) {
  const status = summaryStatusMeta(summary.status);
  const kind = mediaKind(summary.fileMime, summary.fileName);
  const FileIcon = kind === 'video' ? FileVideo : kind === 'audio' ? FileAudio : Paperclip;

  return (
    <article className="glass card summary-card">
      <div className="summary-top">
        <div>
          <h3><Link to={href}>{summary.title}</Link></h3>
          <div className="summary-sub">
            <span className="pill">الأسبوع {summary.week}</span>
            {showCourse ? (
              <span className="summary-course">
                <GraduationCap size={12} /> {summary.courseName}{summary.courseCode ? ` · ${summary.courseCode}` : ''}
              </span>
            ) : null}
          </div>
        </div>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>

      {summary.description ? <p className="summary-desc">{summary.description}</p> : null}

      <div className="summary-meta">
        {summary.studentName ? <span><UserRound size={12} /> {summary.studentName}</span> : null}
        {summary.fileName ? (
          <span title={summary.fileName}>
            <FileIcon size={12} /> {summary.fileName}
          </span>
        ) : null}
        <span><CalendarClock size={12} /> {fmtDate(summary.createdAt)}</span>
      </div>

      {summary.status === 'rejected' && summary.rejectionReason ? (
        <div className="notice danger" style={{ padding: '8px 11px', fontSize: 11.5 }}>
          <AlertCircle size={14} />
          <span>سبب الرفض: {summary.rejectionReason}</span>
        </div>
      ) : null}

      <div className="summary-foot">
        <span className={`due-chip ${summary.status === 'approved' ? 'done' : summary.status === 'rejected' ? 'urgent' : ''}`}>
          {summary.fileName ? fileSize(summary.fileSize) : 'بدون ملف'}
        </span>
        {action || (
          <Link to={href} className="btn btn-ghost btn-sm">
            <FileText size={14} /> التفاصيل
          </Link>
        )}
      </div>
    </article>
  );
}
