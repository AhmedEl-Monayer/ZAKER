import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, ClipboardCheck, Compass, FileCheck2, GraduationCap,
  LayoutDashboard, LogOut, Menu, MessagesSquare, Settings2, ShieldCheck,
  UserRoundCog, Users, UserPlus, FolderKanban, X
} from 'lucide-react';
import { useAuth, homeFor } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { Avatar, FullLoader, IconButton } from './ui.jsx';
import TutorialModal from './TutorialModal.jsx';
import { roleLabel } from '../lib/format.js';
import { DEVELOPER_NAME, DEVELOPER_NAME_AR } from '../lib/credits.js';

const ACCOUNT_ITEMS = [
  { to: '/notifications', label: 'الإشعارات', icon: Bell },
  { to: '/profile', label: 'الملف الشخصي', icon: UserRoundCog }
];

const NAV = {
  student: [
    { section: 'مساحتي', items: [
      { to: '/student', label: 'لوحة التحكم', icon: LayoutDashboard, end: true },
      { to: '/student/courses', label: 'المواد المتاحة', icon: Compass }
    ] },
    { section: 'الملخصات', items: [
      { to: '/student/summaries', label: 'ملخصاتي', icon: FileCheck2 },
      { to: '/chats', label: 'المحادثات', icon: MessagesSquare }
    ] },
    { section: 'الحساب', items: ACCOUNT_ITEMS }
  ],
  admin: [
    { section: 'المتابعة', items: [
      { to: '/admin/approvals', label: 'مراجعة الملخصات', icon: ClipboardCheck, end: true },
      { to: '/chats', label: 'المحادثات', icon: MessagesSquare }
    ] },
    { section: 'الحساب', items: ACCOUNT_ITEMS }
  ],
  developer: [
    { section: 'الإدارة', items: [
      { to: '/admin', label: 'لوحة التحكم', icon: LayoutDashboard, end: true },
      { to: '/admin/approvals', label: 'مراجعة الملخصات', icon: ClipboardCheck },
      { to: '/admin/users', label: 'المستخدمون', icon: Users },
      { to: '/admin/users/new', label: 'إنشاء مستخدم', icon: UserPlus },
      { to: '/admin/courses', label: 'المجموعات', icon: FolderKanban }
    ] },
    { section: 'النظام', items: [
      { to: '/admin/roles', label: 'الصلاحيات', icon: ShieldCheck },
      { to: '/admin/settings', label: 'إعدادات المنصة', icon: Settings2 },
      { to: '/chats', label: 'المحادثات', icon: MessagesSquare },
      ...ACCOUNT_ITEMS
    ] }
  ]
};

function findTitle(pathname) {
  if (pathname.startsWith('/summary/')) return 'تفاصيل الملخص';
  if (pathname.startsWith('/chat/')) return 'المحادثة';
  if (pathname.startsWith('/chats')) return 'المحادثات';
  if (pathname.startsWith('/notifications')) return 'الإشعارات';
  if (pathname.startsWith('/profile')) return 'الملف الشخصي';
  if (pathname.startsWith('/student/courses/')) return 'تفاصيل المادة';
  if (pathname.startsWith('/student/courses')) return 'المواد المتاحة';
  if (pathname.startsWith('/student/my-courses')) return 'مجموعاتي';
  if (pathname.startsWith('/student/summaries')) return 'ملخصاتي';
  if (pathname.startsWith('/admin/approvals')) return 'مراجعة الملخصات';
  if (pathname.startsWith('/admin/users/new')) return 'إنشاء مستخدم';
  if (pathname.startsWith('/admin/users')) return 'إدارة المستخدمين';
  if (pathname.startsWith('/admin/courses')) return 'إدارة المجموعات';
  if (pathname.startsWith('/admin/roles')) return 'الصلاحيات';
  if (pathname.startsWith('/admin/settings')) return 'إعدادات المنصة';
  return 'مساحة العمل';
}

export default function AppShell() {
  const { user, logout, settings, markTutorialSeen } = useAuth();
  const { unread } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);

  // فيديو التعريف يظهر مرة واحدة فقط للطالب بعد إنشاء حسابه وأول دخول.
  useEffect(() => {
    if (user?.role === 'student' && !user.tutorialSeen) setTutorialOpen(true);
  }, [user?.id, user?.role, user?.tutorialSeen]);

  const closeTutorial = () => {
    setTutorialOpen(false);
    markTutorialSeen();
  };

  useEffect(() => {
    setSidebarOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  if (!user) return null;
  const sections = NAV[user.role] || [];
  const today = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    weekday: 'long', day: 'numeric', month: 'long'
  }).format(new Date());

  const doLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      {sidebarOpen ? <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} /> : null}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <Link to={homeFor(user.role)} className="brand">
          <span className="brand-mark"><GraduationCap size={25} /></span>
          <span className="brand-text">
            <strong>{settings.platformName || 'ذاكر'}</strong>
            <small>{settings.facultyName} · {settings.universityName}</small>
          </span>
        </Link>

        <nav className="side-nav">
          {sections.map((section) => (
            <div key={section.section}>
              <div className="nav-section">{section.section}</div>
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                >
                  <item.icon size={18} />
                  <span>{item.label}</span>
                  {item.to === '/notifications' && unread > 0 ? (
                    <span className="nav-badge">{unread > 99 ? '99+' : unread}</span>
                  ) : null}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="side-user">
          <Avatar name={user.fullName} src={user.avatar} size={38} />
          <div className="side-user-info">
            <strong>{user.fullName}</strong>
            <small>{roleLabel(user.role)}</small>
          </div>
          <IconButton icon={LogOut} label="تسجيل الخروج" onClick={doLogout} />
        </div>

        <div className="side-credit">
          <span>تم التطوير بواسطة</span>
          <strong dir="ltr">{DEVELOPER_NAME}</strong>
          <small>{DEVELOPER_NAME_AR}</small>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-start">
            <IconButton className="menu-btn" icon={sidebarOpen ? X : Menu} label="القائمة" onClick={() => setSidebarOpen((v) => !v)} />
            <div className="topbar-title">
              <strong>{findTitle(location.pathname)}</strong>
              <small>{settings.facultyName} · {settings.universityName}</small>
            </div>
          </div>
          <div className="topbar-end">
            <span className="topbar-date">{today}</span>
            <Link to="/notifications" className="bell" aria-label="الإشعارات">
              <Bell size={18} />
              {unread > 0 ? <span className="bell-dot">{unread > 99 ? '99+' : unread}</span> : null}
            </Link>
            <div className="profile-menu-wrap">
              <button className="profile-chip" onClick={() => setMenuOpen((v) => !v)}>
                <Avatar name={user.fullName} src={user.avatar} size={32} />
                <span>
                  <span className="name">{user.fullName}</span>
                  <span className="role">{roleLabel(user.role)}</span>
                </span>
              </button>
              {menuOpen ? (
                <>
                  <div className="menu-backdrop" onClick={() => setMenuOpen(false)} />
                  <div className="profile-menu">
                    <div className="profile-menu-head">
                      <strong>{user.fullName}</strong>
                      <small>@{user.username} · {roleLabel(user.role)}</small>
                    </div>
                    <Link to="/profile"><UserRoundCog size={16} /> الملف الشخصي</Link>
                    <Link to="/notifications"><Bell size={16} /> الإشعارات</Link>
                    <button className="danger" onClick={doLogout}><LogOut size={16} /> تسجيل الخروج</button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </header>

        <main className="content">
          <Suspense fallback={<FullLoader label="جارٍ تحميل الصفحة..." />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      {user.role === 'student' ? (
        <TutorialModal open={tutorialOpen} onClose={closeTutorial} onFinished={closeTutorial} />
      ) : null}
    </div>
  );
}
