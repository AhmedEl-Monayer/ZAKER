import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth, homeFor } from './context/AuthContext.jsx';
import { FullLoader } from './components/ui.jsx';
import AppShell from './components/AppShell.jsx';

// تحميل كل صفحة عند فتحها فقط؛ يقلّل حجم ملف JavaScript الأولي بشكل كبير.
const Login = lazy(() => import('./pages/Login.jsx'));
const Register = lazy(() => import('./pages/Register.jsx'));
const Forgot = lazy(() => import('./pages/Forgot.jsx'));
const Reset = lazy(() => import('./pages/Reset.jsx'));
const CompleteProfile = lazy(() => import('./pages/CompleteProfile.jsx'));
const Notifications = lazy(() => import('./pages/Notifications.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const ChatHub = lazy(() => import('./pages/ChatHub.jsx'));
const ChatPage = lazy(() => import('./pages/ChatPage.jsx'));
const SummaryDetail = lazy(() => import('./pages/SummaryDetail.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

const StudentDashboard = lazy(() => import('./pages/student/Dashboard.jsx'));
const AvailableCourses = lazy(() => import('./pages/student/AvailableCourses.jsx'));
const MyCourses = lazy(() => import('./pages/student/MyCourses.jsx'));
const StudentCourse = lazy(() => import('./pages/student/StudentCourse.jsx'));
const StudentSummaries = lazy(() => import('./pages/student/Summaries.jsx'));

const AdminDashboard = lazy(() => import('./pages/admin/Dashboard.jsx'));
const AdminApprovals = lazy(() => import('./pages/admin/Approvals.jsx'));
const AdminUsers = lazy(() => import('./pages/admin/Users.jsx'));
const AdminCreateUser = lazy(() => import('./pages/admin/CreateUser.jsx'));
const AdminCourses = lazy(() => import('./pages/admin/Courses.jsx'));
const AdminCourseDetail = lazy(() => import('./pages/admin/CourseDetail.jsx'));
const AdminRoles = lazy(() => import('./pages/admin/Roles.jsx'));
const AdminSettings = lazy(() => import('./pages/admin/Settings.jsx'));

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <FullLoader label="جارٍ فتح المنصة..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'student' && !user.profileCompleted) return <Navigate to="/complete-profile" replace />;
  return <Navigate to={homeFor(user.role)} replace />;
}

function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullLoader label="جارٍ التحميل..." />;
  if (user) {
    if (user.role === 'student' && !user.profileCompleted) return <Navigate to="/complete-profile" replace />;
    return <Navigate to={homeFor(user.role)} replace />;
  }
  return children;
}

function ProtectedLayout() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullLoader label="جارٍ تجهيز مساحة العمل..." />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.role === 'student' && !user.profileCompleted) return <Navigate to="/complete-profile" replace />;
  return <AppShell />;
}

function ProfileRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullLoader label="جارٍ التحميل..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'student') return <Navigate to={homeFor(user.role)} replace />;
  if (user.profileCompleted) return <Navigate to="/student" replace />;
  return <CompleteProfile />;
}

function RoleGate({ roles, children }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) return <Navigate to={user ? homeFor(user.role) : '/login'} replace />;
  return children;
}

export default function App() {
  return (
    <Suspense fallback={<FullLoader label="جارٍ تحميل الصفحة..." />}>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
        <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
        <Route path="/forgot" element={<PublicOnly><Forgot /></PublicOnly>} />
        <Route path="/reset" element={<PublicOnly><Reset /></PublicOnly>} />
        <Route path="/complete-profile" element={<ProfileRoute />} />

        <Route element={<ProtectedLayout />}>
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/chats" element={<ChatHub />} />
          <Route path="/chat/:id" element={<ChatPage />} />
          <Route path="/summary/:id" element={<SummaryDetail />} />

          <Route path="/student" element={<RoleGate roles={['student']}><StudentDashboard /></RoleGate>} />
          <Route path="/student/courses" element={<RoleGate roles={['student']}><AvailableCourses /></RoleGate>} />
          <Route path="/student/my-courses" element={<RoleGate roles={['student']}><MyCourses /></RoleGate>} />
          <Route path="/student/courses/:id/:tab?" element={<RoleGate roles={['student']}><StudentCourse /></RoleGate>} />
          <Route path="/student/summaries" element={<RoleGate roles={['student']}><StudentSummaries /></RoleGate>} />

          <Route path="/admin" element={<RoleGate roles={['developer', 'admin']}><AdminDashboard /></RoleGate>} />
          <Route path="/admin/approvals" element={<RoleGate roles={['developer', 'admin']}><AdminApprovals /></RoleGate>} />
          <Route path="/admin/users" element={<RoleGate roles={['developer']}><AdminUsers /></RoleGate>} />
          <Route path="/admin/users/new" element={<RoleGate roles={['developer']}><AdminCreateUser /></RoleGate>} />
          <Route path="/admin/courses" element={<RoleGate roles={['developer']}><AdminCourses /></RoleGate>} />
          <Route path="/admin/courses/:id/:tab?" element={<RoleGate roles={['developer', 'admin']}><AdminCourseDetail /></RoleGate>} />
          <Route path="/admin/roles" element={<RoleGate roles={['developer']}><AdminRoles /></RoleGate>} />
          <Route path="/admin/settings" element={<RoleGate roles={['developer']}><AdminSettings /></RoleGate>} />

          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
