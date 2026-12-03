import { useState, type FormEvent } from 'react';
import { ArrowLeft, Check, BookOpen, FileText, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { supabase, configured, friendly } from '../lib/supabase';
import { Logo } from './ui';
export default function Auth() {
  const [signup, setSignup] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [visible, setVisible] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const f = new FormData(e.currentTarget);
    try {
      if (!configured) throw new Error('تنظیمات Supabase انجام نشده است؛ راهنمای پروژه را ببینید.');
      const email = String(f.get('email')),
        password = String(f.get('password'));
      const { data, error } = signup
        ? await supabase.auth.signUp({
            email,
            password,
            options: { data: { display_name: String(f.get('name') || '') } },
          })
        : await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (!data.session)
        throw new Error('نشست ساخته نشد؛ تنظیم غیرفعال‌بودن تأیید ایمیل را بررسی کنید.');
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-page">
      <header className="auth-top">
        <Logo />
        <span className="subtle">یک جای امن برای چیزهایی که یاد می‌گیری</span>
      </header>
      <main className="auth-grid">
        <section className="auth-story">
          <span className="eyebrow">
            <span className="dot" /> دفتر یادگیری شخصی تو
          </span>
          <h1>
            پرسش‌هایت را جمع کن.
            <br />
            یادگیری‌ات را <em>بساز.</em>
          </h1>
          <p className="story-copy">
            از اولین سؤال تا یک جزوهٔ مرتب؛ کتاب‌ها، درس‌ها و پاسخ‌هایت را اینجا کنار هم نگه دار.
          </p>
          <div className="illustration" aria-hidden="true">
            <div className="orb orb-one" />
            <div className="orb orb-two" />
            <div className="mini-note">
              <span className="tiny-label">مسیر یادگیری من</span>
              <div className="note-title">یک سؤال، یک قدم جلوتر</div>
              <div className="note-line" />
              <div className="note-line short" />
              <div className="note-answer">
                <Check size={17} /> پاسخ را به زبان خودم می‌نویسم
              </div>
            </div>
            <div className="floating-badge">
              <BookOpen size={20} />
              <span>دانسته‌ها، منظم‌تر از همیشه</span>
            </div>
          </div>
          <div className="auth-features">
            <span>
              <ShieldCheck size={18} /> کتابخانهٔ خصوصی
            </span>
            <span>
              <FileText size={18} /> Word و PDF با پاسخ
            </span>
            <span>
              <Check size={18} /> ساده و رایگان
            </span>
          </div>
        </section>
        <section className="auth-card">
          <div className="tabs">
            <button
              className={!signup ? 'active' : ''}
              onClick={() => {
                setSignup(false);
                setError('');
              }}
            >
              ورود به حساب
            </button>
            <button
              className={signup ? 'active' : ''}
              onClick={() => {
                setSignup(true);
                setError('');
              }}
            >
              ساخت حساب
            </button>
          </div>
          <span className="eyebrow">خوش آمدی به دانوش</span>
          <h2>{signup ? 'شروع یک فصل تازه' : 'ادامهٔ مسیر یادگیری'}</h2>
          <p className="subtle">
            {signup
              ? 'کتابخانهٔ شخصی‌ات را در چند لحظه بساز.'
              : 'برای دیدن کتابخانه‌ات وارد حساب شو.'}
          </p>
          <form onSubmit={submit}>
            {signup && (
              <label>
                نام نمایشی <span className="optional">(اختیاری)</span>
                <input
                  name="name"
                  maxLength={100}
                  autoComplete="nickname"
                  placeholder="دوست داری چه صدایت کنیم؟"
                />
              </label>
            )}
            <label>
              ایمیل
              <input
                type="email"
                dir="ltr"
                name="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
              />
            </label>
            <label>
              رمز عبور
              <div className="password-input">
                <input
                  type={visible ? 'text' : 'password'}
                  dir="ltr"
                  name="password"
                  minLength={6}
                  maxLength={128}
                  required
                  autoComplete={signup ? 'new-password' : 'current-password'}
                  placeholder="حداقل ۶ نویسه"
                />
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setVisible(!visible)}
                  aria-label={visible ? 'پنهان‌کردن رمز' : 'نمایش رمز'}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            <div className="notice">
              بازیابی رمز در این نسخه فعال نیست. رمز عبورت را در جای امن نگه دار؛ تأیید ایمیل لازم
              نیست.
            </div>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button disabled={busy} className="primary auth-submit" type="submit">
              {busy ? 'در حال برقراری ارتباط…' : signup ? 'ساخت حساب و شروع' : 'ورود به کتابخانه'}
              <ArrowLeft size={18} />
            </button>
          </form>
          <p className="auth-privacy">
            <ShieldCheck size={15} /> اطلاعات هر حساب فقط در دسترس صاحب آن است.
          </p>
        </section>
      </main>
      <footer className="auth-footer">
        <span>برای یادگیری‌های کوچک، و قدم‌های بزرگ.</span>
        <span>ویژهٔ همراهی با درس‌های هنرستان · نسخهٔ اول</span>
      </footer>
    </div>
  );
}
