import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, GraduationCap, Lock, MessagesSquare, Search } from 'lucide-react';
import { useFetch } from '../hooks/useFetch.js';
import { relativeTime } from '../lib/format.js';
import { Avatar, Badge, EmptyState, FullLoader, PageHead, SearchInput } from '../components/ui.jsx';

export default function ChatHub() {
  const { data, loading, error, reload } = useFetch('/chats/mine');
  const [query, setQuery] = useState('');

  const chats = data?.chats || [];
  const visible = useMemo(() => chats.filter((chat) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return [chat.courseName, chat.courseCode, chat.lastMessage?.body]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(q));
  }), [chats, query]);

  // Keep the chat list fresh even when the live stream is interrupted.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) reload({ silent: true });
    }, 8000);
    const onVisible = () => { if (!document.hidden) reload({ silent: true }); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reload]);

  if (loading) return <FullLoader label="جارٍ تحميل محادثاتك..." />;

  return (
    <div className="page">
      <PageHead
        eyebrow="مساحات النقاش"
        title="المحادثات"
        subtitle="محادثة لكل مجموعة مادة؛ اسأل زملاءك عن الملخص الغائب وتابع النقاشات داخل المجموعة."
      />

      <div className="glass card" style={{ padding: 16 }}>
        <div className="row between wrap gap-12">
          <span className="pill"><MessagesSquare size={13} /> {chats.length} محادثة</span>
          <SearchInput value={query} onChange={setQuery} placeholder="ابحث في المحادثات..." />
        </div>

        <hr className="divider" style={{ margin: '14px 0' }} />

        {error ? (
          <EmptyState icon={MessagesSquare} title="تعذر تحميل المحادثات" text={error} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Search}
            title="لا توجد محادثات مطابقة"
            text="انضم إلى مجموعة مادة لتظهر لك محادثتها هنا."
            action={<Link to="/student/courses" className="btn btn-primary btn-sm"><Compass size={15} /> استعراض المجموعات</Link>}
          />
        ) : (
          <div className="chat-list">
            {visible.map((chat) => (
              <Link to={`/chat/${chat.id}`} key={chat.id} className="chat-list-item" style={{ textDecoration: 'none', color: 'inherit' }}>
                <span className="stat-icon tone-blue" style={{ width: 44, height: 44, borderRadius: 14 }}>
                  <GraduationCap size={20} />
                </span>
                <div className="chat-list-body">
                  <div className="row gap-6 wrap">
                    <strong>محادثة {chat.courseName}</strong>
                    {chat.isLocked ? <Badge tone="danger" icon={Lock}>مغلق</Badge> : null}
                  </div>
                  <small>
                    {chat.lastMessage
                      ? `${chat.lastMessage.senderName}: ${chat.lastMessage.body}`
                      : 'لا توجد رسائل بعد — ابدأ النقاش'}
                  </small>
                </div>
                <div className="chat-list-meta">
                  <small>{chat.lastMessage ? relativeTime(chat.lastMessage.createdAt) : ''}</small>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
