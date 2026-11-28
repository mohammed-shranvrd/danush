import { useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Download,
  Trash2,
  Upload,
  FileText,
  Printer,
  CheckCircle2,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import type { Library, ExportFile, Book, Lesson } from '../lib/types';
import { answerText, fa, labels } from '../lib/types';
import { backupSchema, makeBackup, type Backup } from '../lib/validation';
import {
  downloadBlob,
  downloadFile,
  removeFile,
  storeExport,
  restoreBackup,
  recoverOrphans,
  removeOrphan,
} from '../lib/data';
import {
  buildContent,
  makeDocx,
  waitForFonts,
  validatePdf,
  type ExportContent,
} from '../lib/export';
import { friendly } from '../lib/supabase';
import { Empty } from './ui';
export function Paper({ content }: { content: ExportContent }) {
  return (
    <article className="paper" dir="rtl">
      <header className="paper-title">
        <span>پرسش‌ها و پاسخ‌های درس</span>
        <h1>{content.book.title}</h1>
        <p>
          {[content.book.subject, content.book.grade, content.book.academic_year]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </header>
      {content.lessons.map(({ lesson, questions }) => (
        <section key={lesson.id} className="paper-lesson">
          <h2>
            {lesson.title}
            {lesson.pages && <small>صفحه‌ها: {lesson.pages}</small>}
          </h2>
          {questions.map((q, i) => (
            <section className="paper-question" key={q.id}>
              <h3>
                سؤال {fa(i + 1)}
                {q.source_page && <small>صفحهٔ {fa(q.source_page)}</small>}
              </h3>
              <p className="preserve">{q.text}</p>
              {q.choices.map((c, j) => (
                <p
                  className={q.correct_index === j ? 'paper-correct preserve' : 'preserve'}
                  key={j}
                >
                  {labels[j]}) {c}
                  {q.correct_index === j ? ' (پاسخ صحیح)' : ''}
                </p>
              ))}
              <div className="paper-answer">
                <strong>پاسخ</strong>
                <p className="preserve">{answerText(q)}</p>
                {q.explanation && <p className="preserve">توضیح: {q.explanation}</p>}
              </div>
            </section>
          ))}
        </section>
      ))}
    </article>
  );
}
export function Preview({
  data,
  book,
  lesson,
  refresh,
}: {
  data: Library;
  book: Book;
  lesson?: Lesson;
  refresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [success, setSuccess] = useState('');
  let content: ExportContent | undefined,
    invalid = '';
  try {
    content = buildContent(
      book,
      data.lessons.filter((l) => l.book_id === book.id && (!lesson || l.id === lesson.id)),
      data.questions,
    );
  } catch (e) {
    invalid = friendly(e);
  }
  async function word() {
    if (!content) return;
    setError('');
    setSuccess('');
    try {
      setBusy('در حال ساخت فایل Word…');
      await waitForFonts();
      const blob = await makeDocx(content);
      setBusy('در حال بارگذاری و ثبت فایل در پنل…');
      await storeExport(blob, 'docx', book.title, lesson?.title || null);
      setSuccess('فایل Word ساخته و در فضای خصوصی شما ذخیره شد. از «فایل‌های من» دریافتش کنید.');
      await refresh();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy('');
    }
  }
  async function print() {
    setError('');
    setSuccess('');
    setBusy('در حال آماده‌سازی فونت و چاپ…');
    try {
      await waitForFonts();
      window.print();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy('');
    }
  }
  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSuccess('');
    setError('');
    try {
      setBusy('در حال بررسی و بارگذاری PDF…');
      await validatePdf(file);
      await storeExport(file, 'pdf', book.title, lesson?.title || null);
      setSuccess('PDF انتخاب‌شده در فضای خصوصی شما ذخیره و ثبت شد.');
      await refresh();
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy('');
      e.target.value = '';
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">مرتب، خوانا، همیشه با پاسخ</span>
          <h1>پیش‌نمایش و خروجی</h1>
          <p className="subtle">
            {book.title}
            {lesson ? ` / ${lesson.title}` : ' / همهٔ درس‌ها'}
          </p>
        </div>
        <Link className="secondary" to={lesson ? `/lesson/${lesson.id}` : `/book/${book.id}`}>
          بازگشت
          <ArrowLeft size={17} />
        </Link>
      </div>
      {invalid ? (
        <Empty title="هنوز چیزی برای خروجی نداریم" description={invalid} />
      ) : (
        <>
          <div className="export-toolbar">
            <button className="primary" disabled={!!busy} onClick={() => void word()}>
              <FileText size={18} />
              ساخت و ذخیرهٔ Word
            </button>
            <button className="secondary" disabled={!!busy} onClick={() => void print()}>
              <Printer size={18} />
              ۱. چاپ و ذخیرهٔ PDF
            </button>
            <label className={`secondary upload-button ${busy ? 'disabled' : ''}`}>
              <Upload size={18} />
              ۲. بارگذاری PDF در پنل
              <input
                type="file"
                accept=".pdf,application/pdf"
                disabled={!!busy}
                onChange={(e) => void upload(e)}
              />
            </label>
          </div>
          <div className="notice pdf-notice">
            <strong>مسیر PDF یک مرحلهٔ دستی دارد.</strong> در پنجرهٔ چاپ، مقصد «Save as PDF»، کاغذ A4،
            مقیاس ۱۰۰٪ و بدون header/footer مرورگر را انتخاب کن. سپس همان فایل را از دکمهٔ «۲.
            بارگذاری» انتخاب کن. تا پایان بارگذاری، PDF در پنل ذخیره نشده است. این صفحه را تا اتمام
            باز نگه دار.
          </div>
          <p className="subtle small">
            Word متن قابل ویرایش دارد و به نصب فونت وزیرمتن نیاز دارد. PDF چاپ‌شدهٔ مرورگر فونت را در
            خود دارد؛ ظاهر فایل نهایی را قبل از بارگذاری بررسی کن. همهٔ خروجی‌ها همراه پاسخ هستند.
          </p>
          {busy && (
            <p className="notice" role="status">
              {busy}
            </p>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {success && (
            <p className="success" role="status">
              <CheckCircle2 size={18} />
              {success} <Link to="/files">فایل‌های من</Link>
            </p>
          )}
          <div className="paper-wrap">
            <Paper content={content!} />
          </div>
          {createPortal(
            <div className="print-only">
              <Paper content={content!} />
            </div>,
            document.body,
          )}
        </>
      )}
    </>
  );
}
export function Files({ data, refresh }: { data: Library; refresh: () => Promise<void> }) {
  const [filter, setFilter] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [orphans, setOrphans] = useState<{ path: string; name: string }[]>([]);
  async function run(fn: () => Promise<void>) {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove(file: ExportFile) {
    if (
      !confirm(
        `فایل «${file.name}» برای همیشه از پنل و فضای ذخیره‌سازی حذف شود؟ اطلاعات کتاب‌ها و سؤال‌ها باقی می‌مانند.`,
      )
    )
      return;
    await removeFile(file);
    setMessage('فایل حذف شد.');
    await refresh();
  }
  const rows = data.files.filter((f) =>
    `${f.name} ${f.book_title} ${f.lesson_title || ''}`.includes(filter),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">نسخه‌های ساخته‌شده، در جای امن</span>
          <h1>
            فایل‌های من <span className="count">{fa(data.files.length)}</span>
          </h1>
          <p className="subtle">
            هر خروجی یک نسخهٔ مستقل است؛ تغییر یا حذف کتاب، فایل‌های قبلی را تغییر نمی‌دهد.
          </p>
        </div>
        <ShieldCheck className="heading-icon" size={38} />
      </div>
      <div className="list-toolbar">
        <input
          aria-label="جست‌وجوی فایل"
          placeholder="جست‌وجو در فایل‌ها…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const found = await recoverOrphans();
              setOrphans(found);
              setMessage(
                found.length
                  ? 'فایل‌های ثبت‌نشده پیدا شدند؛ می‌توانید آن‌ها را پاک کنید و دوباره خروجی بگیرید.'
                  : 'فایل ثبت‌نشده‌ای با عمر بیشتر از ۱۰ دقیقه پیدا نشد. برای محافظت از بارگذاری‌های در حال انجام، فایل‌های تازه بررسی نمی‌شوند.',
              );
            })
          }
        >
          بررسی فایل‌های ثبت‌نشده
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {orphans.map((o) => (
        <div className="file-row" key={o.path}>
          <span dir="ltr">{o.name}</span>
          <button
            className="secondary danger-text"
            disabled={busy}
            onClick={() => {
              if (confirm('این فایل فاقد فراداده است. از فضای خصوصی حذف شود؟'))
                void run(async () => {
                  await removeOrphan(o.path);
                  setOrphans((v) => v.filter((x) => x.path !== o.path));
                });
            }}
          >
            پاک‌کردن فایل ثبت‌نشده
          </button>
        </div>
      ))}
      {!rows.length ? (
        <Empty
          title="فایلی اینجا نیست"
          description="از صفحهٔ یک کتاب یا درس، پیش‌نمایش بگیر و خروجی بساز. فایل فقط بعد از تأیید ذخیره اینجا دیده می‌شود."
        />
      ) : (
        <div className="files-list">
          {rows.map((f) => (
            <article className="file-row" key={f.id}>
              <span className={`file-icon ${f.format}`}>
                <FileText size={26} />
                <small>{f.format === 'pdf' ? 'PDF' : 'Word'}</small>
              </span>
              <div className="file-info">
                <h3>{f.name}</h3>
                <p>
                  {f.book_title}
                  {f.lesson_title ? ` / ${f.lesson_title}` : ' / کل کتاب'}
                </p>
                <span>
                  {new Date(f.created_at).toLocaleString('fa-IR')} · {fa(Math.ceil(f.size / 1024))}{' '}
                  کیلوبایت
                </span>
              </div>
              <div className="row-actions">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => void run(() => downloadFile(f))}
                >
                  <Download size={17} />
                  دریافت
                </button>
                <button
                  className="icon-button danger-text"
                  disabled={busy}
                  aria-label={`حذف ${f.name}`}
                  onClick={() => void run(() => remove(f))}
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      <p className="subtle small">
        لینک دریافت فقط ۶۰ ثانیه اعتبار دارد؛ برای دریافت دوباره، دکمه را بزن. اگر حذف ردیف کامل
        نشد، دوباره حذف را اجرا کن.
      </p>
    </>
  );
}
export function BackupPage({ data, refresh }: { data: Library; refresh: () => Promise<void> }) {
  const [pending, setPending] = useState<Backup | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  async function read(e: ChangeEvent<HTMLInputElement>) {
    setPending(null);
    setError('');
    setMessage('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('حداکثر اندازهٔ پشتیبان ۱۰ مگابایت است.');
      const parsed = backupSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success)
        throw new Error(
          'ساختار فایل معتبر نیست؛ هیچ تغییری در اطلاعات شما انجام نشد. فقط پشتیبان نسخهٔ اول دانوش پذیرفته می‌شود.',
        );
      setPending(parsed.data);
    } catch (e) {
      setError(
        e instanceof SyntaxError ? 'فایل JSON خوانا نیست؛ اطلاعات شما تغییری نکرد.' : friendly(e),
      );
    } finally {
      e.target.value = '';
    }
  }
  async function restore() {
    if (!pending) return;
    setBusy(true);
    setError('');
    try {
      await restoreBackup(pending);
      setPending(null);
      setMessage('بازیابی با موفقیت انجام شد. کتاب‌های پشتیبان به کتابخانه اضافه شدند.');
      await refresh();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }
  const lessons = pending?.books.flatMap((b) => b.lessons) || [],
    questions = lessons.flatMap((l) => l.questions);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">یک نسخه برای خیال راحت</span>
          <h1>پشتیبان‌گیری و بازیابی</h1>
          <p className="subtle">کنترل اطلاعاتت دست خودت است.</p>
        </div>
      </div>
      <div className="tools-grid">
        <section className="tool-card">
          <span className="tool-icon">
            <Download />
          </span>
          <h2>دریافت پشتیبان</h2>
          <p>
            کتاب‌ها، درس‌ها، سؤال‌ها و پاسخ‌ها، به ترتیب فعلی در یک فایل JSON. فایل‌های Word و PDF
            را جداگانه از «فایل‌های من» بگیر.
          </p>
          <p className="subtle small">
            پشتیبان رمزگذاری نشده و ممکن است متن شخصی داشته باشد؛ آن را امن نگه دار. اطلاعات ورود،
            توکن و لینک دانلود در آن نیست.
          </p>
          <button
            className="primary"
            onClick={() => {
              const backup = makeBackup(data);
              downloadBlob(
                new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }),
                `danush-backup-${new Date().toISOString().slice(0, 10)}.json`,
              );
            }}
          >
            <Download size={18} />
            دریافت JSON
          </button>
        </section>
        <section className="tool-card">
          <span className="tool-icon warm">
            <Upload />
          </span>
          <h2>بازیابی از فایل</h2>
          <p>
            ابتدا فایل بررسی می‌شود و پیش از ذخیره، تعداد اطلاعات را می‌بینی. بازیابی افزایشی است؛
            اطلاعات فعلی حذف یا جایگزین نمی‌شود.
          </p>
          <label className="secondary upload-button">
            <Upload size={18} />
            انتخاب فایل پشتیبان
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={(e) => void read(e)}
            />
          </label>
          <p className="subtle small">
            نسخهٔ ۱ · حداکثر ۱۰ مگابایت · ثبت تکراری پشتیبان، کتاب‌های تکراری می‌سازد.
          </p>
        </section>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="success" role="status">
          {message}
        </p>
      )}
      {pending && (
        <section className="tool-card restore-preview">
          <h2>پیش‌نمایش بازیابی</h2>
          <p>
            {fa(pending.books.length)} کتاب · {fa(lessons.length)} درس · {fa(questions.length)} سؤال
          </p>
          <ul>
            {pending.books.map((b, i) => (
              <li key={i}>
                {b.title} — {fa(b.lessons.length)} درس
              </li>
            ))}
          </ul>
          <div className="notice">
            همهٔ این اطلاعات در حساب فعلی شما، با شناسه‌های جدید اضافه می‌شوند. فایل‌های خروجی در
            پشتیبان نیستند. خطای ذخیره، کل این بازیابی را برمی‌گرداند.
          </div>
          <div className="modal-actions">
            <button className="primary" disabled={busy} onClick={() => void restore()}>
              {busy ? 'در حال بازیابی…' : 'تأیید و افزودن اطلاعات'}
            </button>
            <button className="secondary" disabled={busy} onClick={() => setPending(null)}>
              انصراف
            </button>
          </div>
        </section>
      )}
    </>
  );
}
export function FontPage() {
  const base = import.meta.env.BASE_URL;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">همان قلم، روی صفحه و کاغذ</span>
          <h1>فونت و راهنمای نصب</h1>
          <p className="subtle">وزیرمتن؛ خوانا برای یادداشت‌ها و جزوه‌های فارسی.</p>
        </div>
      </div>
      <section className="font-specimen">
        <span>Vazirmatn / وزیرمتن</span>
        <h2>دانستن، آغاز ساختن است.</h2>
        <p>پرسش‌های خوب، مسیر یادگیری را روشن می‌کنند.</p>
        <div>ا ب پ ت ث ج چ ح خ د ذ ر ز ژ س ش ص ض ط ظ ع غ ف ق ک گ ل م ن و ه ی</div>
        <div>۰ ۱ ۲ ۳ ۴ ۵ ۶ ۷ ۸ ۹ · English 123</div>
      </section>
      <div className="tools-grid">
        <section className="tool-card">
          <h2>دریافت فونت‌های واقعی</h2>
          <p>
            خانوادهٔ داخلی: <b dir="ltr">Vazirmatn</b>
            <br />
            وزن معمولی: ۴۰۰ · وزن ضخیم: ۷۰۰
            <br />
            دو فایل TTF ثابت؛ بدون ضخیم‌کردن مصنوعی.
          </p>
          <a className="primary" href={`${base}fonts/danush-fonts.zip`} download>
            <Download size={18} />
            بستهٔ فونت و راهنمای نصب
          </a>
          <div className="font-downloads">
            <a href={`${base}fonts/Vazirmatn-Regular.ttf`} download>
              TTF معمولی
            </a>
            <a href={`${base}fonts/Vazirmatn-Bold.ttf`} download>
              TTF ضخیم
            </a>
            <a href={`${base}fonts/OFL.txt`}>مجوز OFL 1.1</a>
          </div>
        </section>
        <section className="tool-card">
          <h2>نصب برای Word در Windows</h2>
          <ol>
            <li>فایل ZIP را دریافت و با Extract All باز کن.</li>
            <li>روی هر دو فایل TTF راست‌کلیک و Install را انتخاب کن.</li>
            <li>تمام پنجره‌های Word را ببند و دوباره باز کن.</li>
            <li>فایل خروجی را باز کن؛ فونت متن باید Vazirmatn باشد.</li>
          </ol>
          <p className="notice">
            فونت در Word تعبیه نشده است. اگر نصب نباشد، Word ممکن است آن را جایگزین کند. PDF چاپ‌شده
            با مرورگر استاندارد به نصب فونت روی دستگاه مقصد نیاز ندارد.
          </p>
        </section>
      </div>
      <section className="tool-card">
        <h2>منبع و شفافیت مجوز</h2>
        <p>
          Google Drive در زمان پیاده‌سازی متصل نبود و فونتی در مخزن اولیه وجود نداشت. این فونت‌ها با
          اعلام صریح از مخزن رسمی وزیرمتن تهیه شده‌اند، نه از فایل‌های ارائه‌شدهٔ شما. مجوز SIL Open
          Font License 1.1، استفادهٔ وب، توزیع همراه برنامه و تعبیه در سند را اجازه می‌دهد. فایل‌ها
          تغییری نکرده‌اند و مجوز همراه بسته است.
        </p>
        <a href="https://github.com/rastikerdar/vazirmatn" target="_blank" rel="noreferrer">
          مخزن رسمی فونت
        </a>
      </section>
    </>
  );
}
