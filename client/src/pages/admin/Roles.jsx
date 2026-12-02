import { Link } from 'react-router-dom';
import {
  GraduationCap, ShieldCheck, UserRoundCog, Users, Wrench
} from 'lucide-react';
import { useFetch } from '../../hooks/useFetch.js';
import { Badge, EmptyState, FullLoader, PageHead, SectionTitle, StatCard } from '../../components/ui.jsx';

const ROLE_META = {
  developer: { icon: Wrench, tone: 'accent', usersKey: 'developers' },
  admin: { icon: ShieldCheck, tone: 'violet', usersKey: 'admins' },
  student: { icon: GraduationCap, tone: 'success', usersKey: 'students' }
};

const PERMISSIONS = [
  { label: 'إنشاء الحسابات وإدارة المستخدمين', developer: true, admin: false, student: false },
  { label: 'إعدادات المنصة', developer: true, admin: false, student: false },
  { label: 'إنشاء مجموعات المادة وشاتاتها', developer: true, admin: true, student: false },
  { label: 'إدارة طلاب المجموعة وإزالتهم', developer: true, admin: true, student: false },
  { label: 'الكتابة في شات المجموعة', developer: true, admin: true, student: true },
  { label: 'إدارة إعدادات شات المجموعة', developer: true, admin: true, student: false },
  { label: 'رفع ملخص أسبوعي', developer: false, admin: false, student: true },
  { label: 'مراجعة الملخصات واعتمادها', developer: true, admin: true, student: false },
  { label: 'استعراض كل الملخصات', developer: true, admin: true, student: false },
  { label: 'استعراض المواد المتاحة', developer: true, admin: true, student: true }
];

export default function AdminRoles() {
  const { data: rolesData, loading: loadingRoles, error } = useFetch('/admin/roles');
  const { data: statsData } = useFetch('/dashboard');

  if (loadingRoles) return <FullLoader label="جارٍ تحميل الصلاحيات..." />;

  const roles = Array.isArray(rolesData) ? rolesData : (rolesData?.roles || []);
  const stats = statsData?.stats || {};

  return (
    <div className="page">
      <PageHead
        eyebrow="أمان المنصة"
        title="الصلاحيات والأدوار"
        subtitle="ثلاثة أدوار فقط: مطور المنصة والأدمن والطالب. لكل دور مساحة عمل مستقلة وصلاحيات تُفحص على الخادم قبل تنفيذ أي عملية."
        actions={<Link to="/admin/users" className="btn btn-secondary btn-sm"><Users size={15} /> إدارة المستخدمين</Link>}
      />

      <div className="grid grid-4">
        <StatCard icon={Users} label="كل الحسابات" value={stats.users} tone="blue" />
        <StatCard icon={Wrench} label="المطورون" value={stats.developers} tone="accent" />
        <StatCard icon={ShieldCheck} label="الأدمن" value={stats.admins} tone="violet" />
        <StatCard icon={GraduationCap} label="الطلاب" value={stats.students} tone="emerald" />
      </div>

      {error ? (
        <EmptyState icon={ShieldCheck} title="تعذر تحميل الأدوار" text={error} />
      ) : (
        <div className="grid-4">
          {roles.map((role) => {
            const meta = ROLE_META[role.id] || {};
            const Icon = meta.icon || UserRoundCog;
            const count = stats[meta.usersKey] ?? 0;
            return (
              <div key={role.id} className="glass card role-card">
                <span className="role-card-icon"><Icon size={20} /></span>
                <div className="grow">
                  <strong>{role.name}</strong>
                  <p>{role.description}</p>
                  <div className="row gap-8 wrap" style={{ marginTop: 10 }}>
                    <Badge tone={meta.tone || 'neutral'}>{count} حساب</Badge>
                    {role.id !== 'developer' ? (
                      <Link to={`/admin/users?role=${role.id}`} className="btn btn-ghost btn-sm">عرض</Link>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="glass card">
        <SectionTitle
          title="مصفوفة الصلاحيات"
          subtitle="هذه الصلاحيات مطبقة فعلياً على مستوى واجهات الخادم، وليست مجرد عرض واجهة."
        />
        <div className="table-wrap" style={{ marginTop: 14 }}>
          <table className="matrix">
            <thead>
              <tr>
                <th>الصلاحية</th>
                <th>المطور</th>
                <th>الأدمن</th>
                <th>الطالب</th>
              </tr>
            </thead>
            <tbody>
              {PERMISSIONS.map((permission) => (
                <tr key={permission.label}>
                  <td>{permission.label}</td>
                  {['developer', 'admin', 'student'].map((role) => (
                    <td key={role} className={permission[role] ? 'yes' : 'no'}>
                      {permission[role] ? '✓' : '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="notice" style={{ marginTop: 14 }}>
          <ShieldCheck size={17} />
          <span>
            الصلاحيات مُطبقة على الخادم قبل كل عملية: المطور يدير الحسابات والإعدادات ويرى كل الملخصات،
            والأدمن يرى ملخصات المجموعات التي يشرف عليها ويوافق عليها، والطالب يرى ملخصاته وملخصات
            مجموعاته المعتمدة فقط. كل طلب يُتحقق من الدور والعضوية قبل تنفيذه.
          </span>
        </div>
      </div>

      <div className="glass card">
        <SectionTitle title="ملاحظات أمنية" subtitle="كيف تحمي المنصة بيانات المستخدمين." />
        <div className="col gap-8" style={{ marginTop: 12 }}>
          <div className="info-row">
            <span className="info-icon"><ShieldCheck size={16} /></span>
            <span className="info-label">كلمات المرور</span>
            <span className="info-value">مُشفَّرة بـ bcrypt ولا تُعاد أبداً</span>
          </div>
          <div className="info-row">
            <span className="info-icon"><ShieldCheck size={16} /></span>
            <span className="info-label">الرقم القومي</span>
            <span className="info-value">مشفَّر AES-256-GCM ويظهر مقنّعاً فقط</span>
          </div>
          <div className="info-row">
            <span className="info-icon"><ShieldCheck size={16} /></span>
            <span className="info-label">الجلسات</span>
            <span className="info-value">كوكيز httpOnly مع إلغاء فوري عند التعطيل</span>
          </div>
          <div className="info-row">
            <span className="info-icon"><ShieldCheck size={16} /></span>
            <span className="info-label">الملفات</span>
            <span className="info-value">تُقدَّم عبر مسارات محمية بفحص الصلاحية</span>
          </div>
        </div>
      </div>
    </div>
  );
}
