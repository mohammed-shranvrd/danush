import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configured = !!url && !!key;
export const supabase = createClient(
  url || 'https://unconfigured.supabase.co',
  key || 'unconfigured',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'danush-auth',
    },
  },
);
export function friendly(error: unknown): string {
  const e = error as { message?: string; code?: string };
  const msg = e?.message || '';
  if (msg.includes('Invalid login')) return 'ایمیل یا رمز عبور درست نیست.';
  if (msg.includes('already registered')) return 'این ایمیل قبلاً ثبت شده است.';
  if (msg.includes('Email not confirmed'))
    return 'تأیید ایمیل هنوز در تنظیمات سرور فعال است؛ با راه‌انداز سایت تماس بگیرید.';
  if (msg.includes('rate limit') || msg.includes('too many'))
    return 'درخواست‌ها زیاد شده است؛ کمی بعد دوباره تلاش کنید.';
  if (msg.includes('fetch') || msg.includes('network') || !navigator.onLine)
    return 'ارتباط برقرار نشد. اینترنت را بررسی و دوباره تلاش کنید؛ متن فرم حفظ شده است.';
  if (e?.code === '23503')
    return 'کتاب یا درس مورد نظر دیگر در دسترس نیست. فهرست را تازه‌سازی کنید.';
  if (e?.code === '23514')
    return 'اطلاعات با قواعد ذخیره‌سازی سازگار نیست؛ فیلدها و پاسخ را بررسی کنید.';
  if (e?.code === '42501') return 'اجازهٔ دسترسی ندارید؛ دوباره وارد حساب شوید.';
  if (error instanceof Error && /[\u0600-\u06ff]/.test(msg)) return msg;
  return 'عملیات انجام نشد. دوباره تلاش کنید؛ اگر ادامه داشت، اتصال و تنظیمات Supabase را بررسی کنید.';
}
