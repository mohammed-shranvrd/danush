import { supabase } from './supabase';
import type { Library, ExportFile } from './types';
import type { Backup } from './validation';
export type Entity = 'books' | 'lessons' | 'questions';
export async function fetchAll<T>(table: string): Promise<T[]> {
  let rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order('id')
      .range(from, from + 999);
    if (error) throw error;
    rows = rows.concat(data as T[]);
    if (data.length < 1000) return rows;
  }
}
export async function loadLibrary(): Promise<Library> {
  const [books, lessons, questions, files] = await Promise.all([
    fetchAll<Library['books'][number]>('danush_books'),
    fetchAll<Library['lessons'][number]>('danush_lessons'),
    fetchAll<Library['questions'][number]>('danush_questions'),
    fetchAll<ExportFile>('danush_exports'),
  ]);
  return {
    books,
    lessons,
    questions,
    files: files.sort((a, b) => b.created_at.localeCompare(a.created_at)),
  };
}
export async function saveRow(entity: Entity, value: object, id?: string) {
  const query = id
    ? supabase.from(`danush_${entity}`).update(value).eq('id', id)
    : supabase.from(`danush_${entity}`).insert(value);
  const { data, error } = await query.select('*').single();
  if (error) throw error;
  if (!data) throw new Error('ذخیره تأیید نشد.');
  return data;
}
export async function deleteRow(entity: Entity, id: string) {
  const { data, error } = await supabase
    .from(`danush_${entity}`)
    .delete()
    .eq('id', id)
    .select('id')
    .single();
  if (error) throw error;
  if (!data) throw new Error('حذف تأیید نشد.');
}
export async function reorder(entity: Entity, ids: string[]) {
  const { error } = await supabase.rpc('danush_reorder', { entity, ids });
  if (error) throw error;
}
export async function restoreBackup(payload: Backup) {
  const { error } = await supabase.rpc('danush_restore', { payload });
  if (error) throw error;
}
const bucket = () => supabase.storage.from('danush-exports');
export async function storeExport(
  blob: Blob,
  format: 'pdf' | 'docx',
  book_title: string,
  lesson_title: string | null,
) {
  if (!blob.size || blob.size > 25 * 1024 * 1024)
    throw new Error('اندازهٔ فایل باید بیشتر از صفر و حداکثر ۲۵ مگابایت باشد.');
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('ابتدا وارد حساب شوید.');
  const id = crypto.randomUUID(),
    storage_path = `${user.id}/${id}.${format}`;
  const name = `${(lesson_title || book_title).replace(/[\\/:*?"<>|]/g, '-').slice(0, 100)}-${new Date().toISOString().replace(/[:.]/g, '-')}.${format}`;
  const { error: uploadError } = await bucket().upload(storage_path, blob, {
    contentType:
      format === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    upsert: false,
  });
  if (uploadError) throw uploadError;
  const { error } = await supabase
    .from('danush_exports')
    .insert({ id, name, format, book_title, lesson_title, storage_path, size: blob.size });
  if (error) {
    // A failed HTTP response may still have committed. Verify before deleting the uploaded object.
    const { data: committed, error: verification } = await supabase
      .from('danush_exports')
      .select('id')
      .eq('id', id)
      .maybeSingle();
    if (committed) return;
    if (verification)
      throw new Error(
        'نتیجهٔ ثبت فایل به‌دلیل قطع ارتباط مشخص نیست. ابتدا «فایل‌های من» را تازه‌سازی کن؛ اگر فایل ثبت نشده بود، «بررسی فایل‌های ثبت‌نشده» را اجرا کن.',
      );
    const { error: cleanup } = await bucket().remove([storage_path]);
    if (cleanup)
      throw new Error(
        'فایل بارگذاری شد اما ثبت اطلاعات و پاک‌سازی ناموفق بود. در بخش «فایل‌های من»، «بررسی فایل‌های ثبت‌نشده» را اجرا کنید.',
      );
    throw error;
  }
}
export async function downloadFile(file: ExportFile) {
  const { data, error } = await bucket().createSignedUrl(file.storage_path, 60, {
    download: file.name,
  });
  if (error) throw error;
  const a = document.createElement('a');
  a.href = data.signedUrl;
  a.rel = 'noopener';
  a.target = '_blank';
  a.click();
}
export async function removeFile(file: ExportFile) {
  const { error } = await bucket().remove([file.storage_path]);
  if (error) throw error;
  const { error: meta } = await supabase.from('danush_exports').delete().eq('id', file.id);
  if (meta)
    throw new Error('محتوای فایل حذف شد ولی حذف ردیف ناموفق بود؛ دوباره دکمهٔ حذف را بزنید.');
}
export async function recoverOrphans() {
  // Never classify files using a stale UI list (another tab may have exported).
  const files = await fetchAll<ExportFile>('danush_exports');
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('دوباره وارد شوید.');
  const all = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await bucket().list(user.id, { limit: 100, offset });
    if (error) throw error;
    all.push(...data);
    if (data.length < 100) break;
  }
  const known = new Set(files.map((f) => f.storage_path));
  return all
    .filter(
      (f) =>
        f.id &&
        Date.now() - new Date(f.created_at ?? Date.now()).getTime() > 10 * 60 * 1000 &&
        !known.has(`${user.id}/${f.name}`),
    )
    .map((f) => ({ path: `${user.id}/${f.name}`, name: f.name }));
}
export async function removeOrphan(path: string) {
  const { data, error: check } = await supabase
    .from('danush_exports')
    .select('id')
    .eq('storage_path', path)
    .maybeSingle();
  if (check) throw check;
  if (data) throw new Error('این فایل اکنون ثبت شده است؛ آن را از فهرست عادی فایل‌ها مدیریت کنید.');
  const { error } = await bucket().remove([path]);
  if (error) throw error;
}
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
