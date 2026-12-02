import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, BookOpen, MessagesSquare, ShieldCheck, UserMinus } from 'lucide-react';
import ChatPanel from '../components/ChatPanel.jsx';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { roleLabel } from '../lib/format.js';
import { Avatar, Badge, Button, Card, ConfirmModal, EmptyState, PageHead } from '../components/ui.jsx';

const MODE_LABEL = {
  all: 'الكتابة متاحة للجميع',
  staff: 'الكتابة متاحة للإدارة فقط',
  readonly: 'قراءة فقط'
};

export default function ChatPage() {
  const { id } = useParams();
  const { data, reload } = useFetch(`/chats/${id}`);
  const { push } = useToast();
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);
  const chat = data?.chat;
  const members = (data?.members || []).map((member) => ({
    ...member,
    fullName: member.fullName || member.full_name
  }));

  const removeMember = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const result = await api(`/chats/${id}/members/${removeTarget.id}`, { method: 'DELETE' });
      push(result.message || 'تمت إزالة الطالب من المجموعة');
      setRemoveTarget(null);
      await reload({ silent: true });
    } catch (err) {
      push(err.message, 'error');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="محادثة"
        title={chat ? `شات ${chat.courseName}` : 'المحادثة'}
        subtitle={chat ? `${chat.courseName}${chat.courseCode ? ` · ${chat.courseCode}` : ''}` : 'جارٍ تحميل بيانات المحادثة...'}
        actions={(
          <Link to="/chats" className="btn btn-ghost btn-sm">
            <ArrowRight size={15} /> كل المحادثات
          </Link>
        )}
      />

      <div className="summary-body-grid" style={{ gridTemplateColumns: 'minmax(0, 1.7fr) minmax(250px, 0.7fr)' }}>
        <ChatPanel chatId={id} />

        <div className="col gap-16">
          {chat ? (
            <Card className="course-side-card">
              <h3>بيانات المحادثة</h3>
              <div className="info-row">
                <span className="info-icon"><BookOpen size={16} /></span>
                <span className="info-label">المادة</span>
                <span className="info-value">{chat.courseName}</span>
              </div>
              {chat.courseCode ? (
                <div className="info-row">
                  <span className="info-icon"><BookOpen size={16} /></span>
                  <span className="info-label">الكود</span>
                  <span className="info-value" dir="ltr">{chat.courseCode}</span>
                </div>
              ) : null}
              <div className="info-row">
                <span className="info-icon"><ShieldCheck size={16} /></span>
                <span className="info-label">النوع</span>
                <span className="info-value">{MODE_LABEL[chat.writeMode] || 'شات المجموعة'}</span>
              </div>
              <Badge tone={chat.isLocked ? 'danger' : chat.canWrite ? 'success' : 'warning'} icon={chat.isLocked ? undefined : ShieldCheck}>
                {chat.isLocked ? 'المحادثة مغلقة' : chat.canWrite ? 'يمكنك المشاركة' : 'قراءة فقط'}
              </Badge>
            </Card>
          ) : null}

          <Card className="course-side-card">
            <h3>الأعضاء ({members.length})</h3>
            {members.length === 0 ? (
              <EmptyState compact icon={MessagesSquare} title="لا يوجد أعضاء" text="سيظهر الأعضاء بعد تحميل المحادثة." />
            ) : (
              <div className="col gap-8">
                {members.map((member) => (
                  <div className="row gap-8" key={member.id}>
                    <Avatar name={member.fullName} src={member.avatar} size={32} />
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="small strong" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{member.fullName}</div>
                      <div className="tiny muted">{roleLabel(member.role)}</div>
                    </div>
                    {chat?.canRemoveMembers && member.role === 'student' ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={UserMinus}
                        aria-label={`إزالة ${member.fullName} من المجموعة`}
                        title="إزالة الطالب من المجموعة"
                        onClick={() => setRemoveTarget(member)}
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={removeMember}
        loading={removing}
        title="إزالة الطالب من المجموعة"
        message={`سيتم إخراج ${removeTarget?.fullName || 'الطالب'} من هذه المجموعة وسيفقد الوصول إلى ملخصاتها وشاتها. هل تريد المتابعة؟`}
        confirmLabel="إزالة الطالب"
      />
    </div>
  );
}
