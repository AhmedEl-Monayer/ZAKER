import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, GraduationCap, IdCard, LockKeyhole, Phone,
  ShieldCheck, Sparkles, UserRound
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { Button, ErrorNote, Field, Input } from '../components/ui.jsx';
import { DEVELOPER_CREDIT, DEVELOPER_NAME_AR } from '../lib/credits.js';

export default function Register() {
  const { register, settings } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: '',
    nationalId: '',
    phone: '',
    password: '',
    confirm: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirm) {
      setError('كلمتا المرور غير متطابقتين');
      return;
    }
    setLoading(true);
    try {
      await register({
        fullName: form.fullName.trim(),
        nationalId: form.nationalId.trim(),
        phone: form.phone.trim(),
        password: form.password
      });
      navigate('/student', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-hero">
        <div className="auth-brand">
          <span className="brand-mark"><GraduationCap size={25} /></span>
          <div>
            <strong>{settings.platformName}</strong>
            <small>{settings.facultyName} · {settings.universityName}</small>
          </div>
        </div>

        <div>
          <h2>اعمل حسابك في دقيقة<br /><span>وابدأ ارفع ملخصاتك</span></h2>
          <p>
            سجّل باسمك ورقمك القومي، وارفع ملخص الأسبوع اللي شرحته. مفيش تعقيد:
            اختار المادة، اختار الأسبوع، وارفع الملف أو الفيديو أو التسجيل الصوتي.
          </p>
        </div>

        <div className="auth-features">
          <div className="auth-feature"><ShieldCheck size={17} /><span>بياناتك محفوظة ومشفّرة بأمان</span></div>
          <div className="auth-feature"><LockKeyhole size={17} /><span>بعد التسجيل تقدر تغيّر كلمة المرور فقط</span></div>
        </div>

        <div className="auth-hero-foot">
          <span className="dot" />
          <span>التسجيل متاح لطلاب كلية الهندسة</span>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <span className="eyebrow"><Sparkles size={13} /> حساب طالب جديد</span>
          <h1>سجّل حسابك</h1>
          <p className="auth-sub">اكتب بياناتك الحقيقية كما في شؤون الطلاب.</p>

          <form onSubmit={submit}>
            <Field label="الاسم الكامل" required>
              <Input
                icon={UserRound}
                value={form.fullName}
                onChange={update('fullName')}
                placeholder="مثال: عمر خالد محمد"
                autoComplete="name"
                minLength={3}
                maxLength={120}
                autoFocus
                required
              />
            </Field>

            <Field label="الرقم القومي" hint="14 رقماً · هتسجل بيه دخولك" required>
              <Input
                icon={IdCard}
                value={form.nationalId}
                onChange={update('nationalId')}
                placeholder="30001011234567"
                inputMode="numeric"
                maxLength={14}
                required
              />
            </Field>

            <Field label="رقم الموبايل" hint="اختياري · للتواصل فقط">
              <Input
                icon={Phone}
                value={form.phone}
                onChange={update('phone')}
                placeholder="01xxxxxxxxx"
                inputMode="tel"
                autoComplete="tel"
              />
            </Field>

            <div className="form-grid">
              <Field label="كلمة المرور" hint="8 أحرف على الأقل وتحتوي حروفاً وأرقاماً" required>
                <Input
                  icon={LockKeyhole}
                  type="password"
                  value={form.password}
                  onChange={update('password')}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </Field>
              <Field label="تأكيد كلمة المرور" required>
                <Input
                  icon={LockKeyhole}
                  type="password"
                  value={form.confirm}
                  onChange={update('confirm')}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </Field>
            </div>

            <div className="notice warning" style={{ marginBottom: 14 }}>
              <ShieldCheck size={17} />
              <span>بعد إنشاء الحساب، الاسم والرقم القومي والصورة ثابتة ومش هتقدر تغيّرها. التغيير الوحيد المتاح هو كلمة المرور.</span>
            </div>

            {error ? <ErrorNote>{error}</ErrorNote> : null}

            <Button type="submit" size="lg" loading={loading} icon={ArrowLeft} className="btn-block">
              إنشاء الحساب والدخول
            </Button>

            <div className="auth-links">
              <Link to="/login"><ArrowRight size={12} style={{ verticalAlign: '-2px', marginInlineEnd: 4 }} /> عندك حساب؟ سجّل الدخول</Link>
            </div>
          </form>

          <div className="auth-foot">
            © {new Date().getFullYear()} {settings.facultyName} · {settings.universityName}
            <br /><span className="dev-credit" dir="ltr">{DEVELOPER_CREDIT}</span>
            <span className="dev-credit">{DEVELOPER_NAME_AR}</span>
          </div>
        </div>
      </section>
    </div>
  );
}
