import { displayQuestionText } from './lib/blanks';
import { installPersianValidation } from './lib/formMessages';
import { useEffect, useState, useCallback, createContext, useContext, type ReactNode } from 'react';
import { HashRouter, Routes, Route, Link, NavLink, useParams, useNavigate } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import {
  BookOpen,
  LibraryBig,
  Files as FilesIcon,
  Archive,
  Type,
  Search,
  Plus,
  ChevronLeft,
  ArrowLeft,
  LogOut,
  RefreshCw,
  WifiOff,
  CheckCircle2,
  FileText,
  GraduationCap,
  Sparkles,
  LayoutGrid,
  List,
  ShieldCheck,
  Menu,
  X,
} from 'lucide-react';
import Auth from './components/Auth';
import { Logo, Empty, AddButton, RowActions } from './components/ui';
import { EntityForm, QuestionForm } from './components/Forms';
import { BackupPage, Files, FontPage, Preview } from './components/Tools';
import { supabase, friendly } from './lib/supabase';
import { loadLibrary, saveRow, deleteRow, reorder, type Entity } from './lib/data';
import {
  emptyLibrary,
  ordered,
  fa,
  kindLabel,
  answerText,
  labels,
  type Library,
  type Book,
  type Lesson,
  type Question,
  type QuestionInput,
} from './lib/types';
interface ContextValue {
  data: Library;
  refresh: () => Promise<void>;
  notify: (text: string) => void;
  run: (fn: () => Promise<void>, message: string) => Promise<void>;
  busy: boolean;
  acceptQuestion: (q: Question) => void;
}
const Context = createContext<ContextValue>(null!);
const useLibrary = () => useContext(Context);
function NotFound() {
  return (
    <Empty
      title="این صفحه پیدا نشد"
      description="ممکن است این کتاب یا درس حذف شده باشد یا متعلق به حساب شما نباشد."
      action={
        <Link className="primary" to="/">
          بازگشت به کتابخانه
        </Link>
      }
    />
  );
}
function Crumb({ book, lesson }: { book: Book; lesson?: Lesson }) {
  return (
    <nav className="breadcrumb" aria-label="مسیر صفحه">
      <Link to="/">کتابخانهٔ من</Link>
      <ChevronLeft size={14} />
      {lesson ? (
        <>
          <Link to={`/book/${book.id}`}>{book.title}</Link>
          <ChevronLeft size={14} />
          <span>{lesson.title}</span>
        </>
      ) : (
        <span>{book.title}</span>
      )}
    </nav>
  );
}
function Stat({ icon, number, label }: { icon: ReactNode; number: number; label: string }) {
  return (
    <div className="stat">
      <span className="stat-icon">{icon}</span>
      <div>
        <strong>{fa(number)}</strong>
        <span>{label}</span>
      </div>
    </div>
  );
}
function useMove(entity: Entity, rows: { id: string }[]) {
  const { run } = useLibrary();
  return (id: string, direction: -1 | 1) => {
    const ids = rows.map((r) => r.id),
      i = ids.indexOf(id),
      to = i + direction;
    if (to < 0 || to >= ids.length) return;
    [ids[i], ids[to]] = [ids[to], ids[i]];
    void run(() => reorder(entity, ids), 'ترتیب نمایش ذخیره شد.');
  };
}
function LibraryPage() {
  const { data, run, busy, notify, refresh } = useLibrary();
  const [query, setQuery] = useState(''),
    [editing, setEditing] = useState<Book | null | undefined>(),
    [view, setView] = useState('grid');
  const books = ordered(data.books),
    move = useMove('books', books);
  const filtered = books.filter((b) =>
    `${b.title} ${b.subject} ${b.grade} ${b.teacher_name || ''}`.includes(query),
  );
  const matchedLessons = query ? data.lessons.filter((l) => l.title.includes(query)) : [];
  const matchedQuestions = query
    ? data.questions.filter((q) =>
        `${q.text} ${q.answer} ${q.choices.join(' ')} ${q.explanation}`.includes(query),
      )
    : [];
  async function remove(b: Book) {
    const lessons = data.lessons.filter((l) => l.book_id === b.id),
      count = data.questions.filter((q) => lessons.some((l) => l.id === q.lesson_id)).length;
    if (
      confirm(
        `کتاب «${b.title}» همراه ${fa(lessons.length)} درس و ${fa(count)} سؤال و پاسخ حذف شود؟ این کار برگشت‌پذیر نیست. فایل‌های Word و PDF ذخیره‌شده حذف نمی‌شوند.`,
      )
    )
      await run(() => deleteRow('books', b.id), 'کتاب و محتوای آن حذف شدند.');
  }
  return (
    <>
      <section className="welcome-banner">
        <div>
          <span className="eyebrow">هر روز، کمی بیشتر یاد بگیر</span>
          <h1>
            کتابخانهٔ من<span className="title-dot">.</span>
          </h1>
          <p>همهٔ پرسش‌ها و پاسخ‌هایت؛ مرتب، شخصی و همیشه کنارت.</p>
          <AddButton onClick={() => setEditing(null)}>افزودن کتاب جدید</AddButton>
        </div>
        <div className="shelf-art" aria-hidden="true">
          <div className="art-book art-book-one">
            <span>پرسش</span>
          </div>
          <div className="art-book art-book-two">
            <span>یادگیری</span>
          </div>
          <div className="art-book art-book-three">
            <span>پاسخ</span>
          </div>
          <span className="shelf" />
          <Sparkles className="spark-one" size={23} />
          <Sparkles className="spark-two" size={15} />
        </div>
      </section>
      <div className="stats">
        <Stat icon={<BookOpen size={23} />} number={data.books.length} label="کتاب در کتابخانه" />
        <Stat
          icon={<GraduationCap size={23} />}
          number={data.lessons.length}
          label="درس برای یادگیری"
        />
        <Stat icon={<FileText size={23} />} number={data.questions.length} label="پرسش با پاسخ" />
        <Stat icon={<FilesIcon size={23} />} number={data.files.length} label="فایل ذخیره‌شده" />
      </div>
      <div className="section-heading">
        <div>
          <h2>
            کتاب‌های تو <span className="count">{fa(books.length)}</span>
          </h2>
          <p className="subtle small">برای دیدن درس‌ها، یک کتاب را باز کن.</p>
        </div>
        <div className="view-switch">
          <button
            className={view === 'grid' ? 'active' : ''}
            aria-label="نمای کارت"
            onClick={() => setView('grid')}
          >
            <LayoutGrid size={18} />
          </button>
          <button
            className={view === 'list' ? 'active' : ''}
            aria-label="نمای فهرست"
            onClick={() => setView('list')}
          >
            <List size={18} />
          </button>
        </div>
      </div>
      <div className="search-box">
        <Search size={19} />
        <input
          aria-label="جست‌وجو در کتاب‌ها، درس‌ها و سؤال‌ها"
          placeholder="جست‌وجو در کتاب‌ها، درس‌ها و سؤال‌ها…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button
            className="icon-button"
            aria-label="پاک‌کردن جست‌وجو"
            onClick={() => setQuery('')}
          >
            <X size={16} />
          </button>
        )}
      </div>
      {filtered.length ? (
        <div className={`book-grid ${view === 'list' ? 'book-list' : ''}`}>
          {filtered.map((b) => {
            const lessons = data.lessons.filter((l) => l.book_id === b.id),
              questions = data.questions.filter((q) => lessons.some((l) => l.id === q.lesson_id)),
              i = books.indexOf(b);
            return (
              <article className="book-card" key={b.id}>
                <div className={`book-cover tone-${i % 4}`}>
                  <span className="cover-number">{fa(i + 1).padStart(2, '۰')}</span>
                  <BookOpen size={35} strokeWidth={1.4} />
                  <span className="cover-subject">{b.subject || 'دفتر پرسش‌های من'}</span>
                </div>
                <div className="book-card-body">
                  <div className="book-meta">
                    <span>{b.grade ? `پایهٔ ${b.grade}` : 'کتاب شخصی'}</span>
                    <span>{b.academic_year}</span>
                  </div>
                  <h3>
                    <Link to={`/book/${b.id}`}>{b.title}</Link>
                  </h3>
                  <p className="subtle small">
                    {fa(lessons.length)} درس <span className="separator">·</span>{' '}
                    {fa(questions.length)} سؤال
                  </p>
                  {b.teacher_name && <p className="subtle small">دبیر: {b.teacher_name}</p>}
                  <div className="book-card-footer">
                    <Link to={`/book/${b.id}`} className="text-button">
                      بازکردن کتاب
                      <ArrowLeft size={16} />
                    </Link>
                    <RowActions
                      disabled={busy}
                      first={i === 0}
                      last={i === books.length - 1}
                      onMove={(d) => move(b.id, d)}
                      onEdit={() => setEditing(b)}
                      onDelete={() => void remove(b)}
                    />
                  </div>
                </div>
              </article>
            );
          })}
          <button className="add-book-card" onClick={() => setEditing(null)}>
            <span>
              <Plus size={26} />
            </span>
            <strong>جا برای یک کتاب تازه</strong>
            <small>یک قدم دیگر در مسیر یادگیری</small>
          </button>
        </div>
      ) : (
        <Empty
          title={query ? 'کتاب مطابق جست‌وجو پیدا نشد' : 'اولین کتابت را اضافه کن'}
          description={
            query
              ? 'نتیجه‌های درس و سؤال را پایین‌تر بررسی کن.'
              : 'اسم کتاب را بنویس؛ بعد درس‌ها و سؤال‌ها را یکی‌یکی به آن اضافه کن.'
          }
          action={
            !query && <AddButton onClick={() => setEditing(null)}>افزودن اولین کتاب</AddButton>
          }
        />
      )}
      <div className="learning-tip">
        <span>
          <Sparkles size={21} />
        </span>
        <div>
          <strong>کم بنویس، پیوسته پیش برو.</strong>
          <p>پاسخ‌دادن به یک سؤال با زبان خودت، از چند بار خواندن آن ماندگارتر است.</p>
        </div>
      </div>
      {query && (
        <section className="search-results">
          <h2>در درس‌ها و سؤال‌ها</h2>
          {!matchedLessons.length && !matchedQuestions.length && (
            <p className="subtle">نتیجه‌ای پیدا نشد.</p>
          )}
          {matchedLessons.map((l) => (
            <Link className="search-result" to={`/book/${l.book_id}`} key={l.id}>
              <BookOpen size={18} />
              <div>
                <strong>{l.title}</strong>
                <small>{data.books.find((b) => b.id === l.book_id)?.title} · درس</small>
              </div>
              <ArrowLeft size={16} />
            </Link>
          ))}
          {matchedQuestions.map((q) => (
            <Link className="search-result" to={`/lesson/${q.lesson_id}`} key={q.id}>
              <FileText size={18} />
              <div>
                <strong>{q.text.slice(0, 140)}</strong>
                <small>{data.lessons.find((l) => l.id === q.lesson_id)?.title} · سؤال</small>
              </div>
              <ArrowLeft size={16} />
            </Link>
          ))}
        </section>
      )}
      {editing !== undefined && (
        <EntityForm
          entity="book"
          initial={editing || undefined}
          onClose={() => setEditing(undefined)}
          onSave={async (values) => {
            await saveRow(
              'books',
              editing
                ? values
                : {
                    ...values,
                    position: books.length ? Math.max(...books.map((b) => b.position)) + 1 : 0,
                  },
              editing?.id,
            );
            notify('کتاب ذخیره شد.');
            await refresh();
          }}
        />
      )}
    </>
  );
}
function BookPage() {
  const { id } = useParams(),
    { data, run, busy, notify, refresh } = useLibrary();
  const [editing, setEditing] = useState<Lesson | null | undefined>(),
    [query, setQuery] = useState('');
  const book = data.books.find((b) => b.id === id),
    lessons = ordered(data.lessons.filter((l) => l.book_id === id)),
    move = useMove('lessons', lessons);
  if (!book) return <NotFound />;
  async function remove(l: Lesson) {
    const count = data.questions.filter((q) => q.lesson_id === l.id).length;
    if (
      confirm(
        `درس «${l.title}» همراه ${fa(count)} سؤال و پاسخ حذف شود؟ فایل‌های خروجی قبلی باقی می‌مانند.`,
      )
    )
      await run(() => deleteRow('lessons', l.id), 'درس و سؤال‌هایش حذف شدند.');
  }
  return (
    <>
      <Crumb book={book} />
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {book.subject || 'کتابخانهٔ شخصی'}
            {book.grade ? ` · پایهٔ ${book.grade}` : ''}
          </span>
          <h1>{book.title}</h1>
          <p className="subtle">
            {[
              book.academic_year,
              book.publisher,
              book.edition && `چاپ ${book.edition}`,
              book.teacher_name && `دبیر: ${book.teacher_name}`,
            ]
              .filter(Boolean)
              .join(' · ') || 'درس‌ها را بچین، بعد پرسش‌ها را اضافه کن.'}
          </p>
        </div>
        <div className="heading-actions">
          <Link className="secondary" to={`/preview/book/${book.id}`}>
            <FileText size={18} />
            پیش‌نمایش و خروجی کتاب
          </Link>
          <AddButton onClick={() => setEditing(null)}>افزودن درس</AddButton>
        </div>
      </div>
      <div className="section-heading">
        <h2>
          درس‌های این کتاب <span className="count">{fa(lessons.length)}</span>
        </h2>
        <span className="subtle small">مرتب‌سازی با دکمه‌های بالا و پایین</span>
      </div>
      <div className="search-box">
        <Search size={18} />
        <input
          aria-label="جست‌وجوی درس"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="عنوان درس را جست‌وجو کن…"
        />
      </div>
      {!lessons.length ? (
        <Empty
          title="کتابت منتظر اولین درس است"
          description="هر بخش یا فصل را به‌عنوان یک درس اضافه کن."
          action={<AddButton onClick={() => setEditing(null)}>افزودن درس اول</AddButton>}
        />
      ) : (
        <div className="lesson-list">
          {lessons
            .filter((l) => l.title.includes(query))
            .map((l) => {
              const i = lessons.indexOf(l);
              return (
                <article className="lesson-row" key={l.id}>
                  <span className="lesson-number">{fa(i + 1)}</span>
                  <div className="lesson-info">
                    <h3>
                      <Link to={`/lesson/${l.id}`}>{l.title}</Link>
                    </h3>
                    <p>
                      {fa(data.questions.filter((q) => q.lesson_id === l.id).length)} سؤال
                      {l.pages ? ` · صفحه‌های ${l.pages}` : ''}
                    </p>
                  </div>
                  <RowActions
                    disabled={busy}
                    first={i === 0}
                    last={i === lessons.length - 1}
                    onMove={(d) => move(l.id, d)}
                    onEdit={() => setEditing(l)}
                    onDelete={() => void remove(l)}
                  />
                  <Link
                    className="secondary lesson-open"
                    to={`/lesson/${l.id}`}
                    aria-label={`بازکردن ${l.title}`}
                  >
                    بازکردن درس <ChevronLeft size={18} />
                  </Link>
                </article>
              );
            })}
          {!lessons.some((l) => l.title.includes(query)) && (
            <p className="subtle">درسی پیدا نشد.</p>
          )}
        </div>
      )}
      {editing !== undefined && (
        <EntityForm
          entity="lesson"
          initial={editing || undefined}
          onClose={() => setEditing(undefined)}
          onSave={async (values) => {
            await saveRow(
              'lessons',
              editing
                ? values
                : {
                    ...values,
                    book_id: book.id,
                    position: lessons.length ? Math.max(...lessons.map((l) => l.position)) + 1 : 0,
                  },
              editing?.id,
            );
            notify('درس ذخیره شد.');
            await refresh();
          }}
        />
      )}
    </>
  );
}
function LessonPage() {
  const { id } = useParams(),
    { data, run, busy, notify, acceptQuestion } = useLibrary();
  const [editing, setEditing] = useState<Question | undefined>(),
    [quickOpen, setQuickOpen] = useState(true),
    [query, setQuery] = useState(''),
    [kind, setKind] = useState('all');
  const lesson = data.lessons.find((l) => l.id === id),
    book = data.books.find((b) => b.id === lesson?.book_id),
    questions = ordered(data.questions.filter((q) => q.lesson_id === id)),
    move = useMove('questions', questions);
  if (!lesson || !book) return <NotFound />;
  async function saveQuestion(value: QuestionInput, questionId?: string) {
    const saved = await saveRow(
      'questions',
      {
        ...value,
        lesson_id: lesson!.id,
        ...(!questionId
          ? { position: questions.length ? Math.max(...questions.map((q) => q.position)) + 1 : 0 }
          : {}),
      },
      questionId,
    );
    acceptQuestion(saved as Question);
    notify('سؤال ذخیره شد.');
  }
  async function remove(q: Question) {
    if (confirm('این سؤال و پاسخ آن برای همیشه حذف شوند؟ فایل‌های خروجی قبلی تغییر نمی‌کنند.'))
      await run(() => deleteRow('questions', q.id), 'سؤال حذف شد.');
  }
  const filtered = questions.filter(
    (q) =>
      (kind === 'all' || q.kind === kind) &&
      `${q.text} ${q.answer} ${q.choices.join(' ')} ${q.explanation}`.includes(query),
  );
  return (
    <>
      <Crumb book={book} lesson={lesson} />
      <div className="page-heading">
        <div>
          <span className="eyebrow">{book.title}</span>
          <h1>{lesson.title}</h1>
          <p className="subtle">
            {fa(questions.length)} سؤال پاسخ‌دار{lesson.pages ? ` · صفحه‌های ${lesson.pages}` : ''}
          </p>
        </div>
        <div className="heading-actions">
          <Link className="secondary" to={`/preview/lesson/${lesson.id}`}>
            <FileText size={18} />
            پیش‌نمایش و خروجی درس
          </Link>
          <AddButton
            onClick={() => {
              setQuickOpen(true);
              requestAnimationFrame(() =>
                document.querySelector('.quick-composer textarea')?.scrollIntoView({
                  behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                    ? 'instant'
                    : 'smooth',
                  block: 'center',
                }),
              );
            }}
          >
            افزودن سؤال
          </AddButton>
        </div>
      </div>
      {quickOpen && (
        <QuestionForm
          key={lesson.id}
          mode="inline"
          bookTitle={book.title}
          lessonTitle={lesson.title}
          nextNumber={questions.length + 1}
          onClose={() => setQuickOpen(false)}
          onSave={saveQuestion}
        />
      )}
      <div className="list-toolbar">
        <div className="search-box">
          <Search size={18} />
          <input
            aria-label="جست‌وجوی سؤال و پاسخ"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جست‌وجو در سؤال‌ها و پاسخ‌ها…"
          />
        </div>
        <label className="filter-label">
          نوع سؤال
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="all">همهٔ نوع‌ها</option>
            {Object.entries(kindLabel).map(([v, t]) => (
              <option value={v} key={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!filtered.length ? (
        <Empty
          title={questions.length ? 'سؤالی مطابق فیلتر پیدا نشد' : 'با یک پرسش شروع کن'}
          description="سؤال و پاسخ را با زبان خودت وارد کن. با «ذخیره و سؤال بعدی» می‌توانی پی‌درپی بنویسی."
          action={
            <AddButton
              onClick={() => {
                setQuickOpen(true);
                requestAnimationFrame(() =>
                  document.querySelector('.quick-composer textarea')?.scrollIntoView({
                    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                      ? 'instant'
                      : 'smooth',
                    block: 'center',
                  }),
                );
              }}
            >
              افزودن سؤال
            </AddButton>
          }
        />
      ) : (
        <div className="question-list">
          {filtered.map((q) => {
            const i = questions.indexOf(q);
            return (
              <article className="question-card" key={q.id}>
                <div className="question-top">
                  <div className="question-tags">
                    <strong>سؤال {fa(i + 1)}</strong>
                    <span className={`kind-tag ${q.kind}`}>{kindLabel[q.kind]}</span>
                    {q.source_page && (
                      <span className="subtle small">صفحهٔ {fa(q.source_page)}</span>
                    )}
                  </div>
                  <RowActions
                    disabled={busy}
                    first={i === 0}
                    last={i === questions.length - 1}
                    onMove={(d) => move(q.id, d)}
                    onEdit={() => setEditing(q)}
                    onDelete={() => void remove(q)}
                  />
                </div>
                <p className="question-text preserve">{displayQuestionText(q)}</p>
                {q.choices.length > 0 && (
                  <div className="question-options">
                    {q.choices.map((c, j) => (
                      <div
                        className={`question-option ${q.correct_index === j ? 'correct' : ''}`}
                        key={j}
                      >
                        <span>{labels[j]}</span>
                        <p className="preserve">{c}</p>
                        {q.correct_index === j && <CheckCircle2 size={17} />}
                      </div>
                    ))}
                  </div>
                )}
                <div className="answer-block">
                  <span>
                    <CheckCircle2 size={17} /> پاسخ
                  </span>
                  <p className="preserve">{answerText(q)}</p>
                  {q.explanation && (
                    <p className="preserve explanation">
                      <b>توضیح: </b>
                      {q.explanation}
                    </p>
                  )}
                </div>
                <div className="question-date">
                  ایجاد: {new Date(q.created_at).toLocaleDateString('fa-IR')} · آخرین ویرایش:{' '}
                  {new Date(q.updated_at).toLocaleString('fa-IR')}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {editing && (
        <QuestionForm
          key={editing.id}
          bookTitle={book.title}
          lessonTitle={lesson.title}
          initial={editing}
          onClose={() => setEditing(undefined)}
          onSave={saveQuestion}
        />
      )}
    </>
  );
}
function PreviewPage() {
  const { entity, id } = useParams(),
    { data, refresh } = useLibrary();
  const lesson = entity === 'lesson' ? data.lessons.find((l) => l.id === id) : undefined,
    book = data.books.find((b) => b.id === (entity === 'lesson' ? lesson?.book_id : id));
  if (!book || (entity === 'lesson' && !lesson)) return <NotFound />;
  return <Preview data={data} refresh={refresh} book={book} lesson={lesson} />;
}
function Shell({ session }: { session: Session }) {
  const [data, setData] = useState<Library>(emptyLibrary),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [offline, setOffline] = useState(!navigator.onLine),
    [menu, setMenu] = useState(false);
  const navigate = useNavigate();
  const refresh = useCallback(async () => {
    try {
      const value = await loadLibrary();
      setData(value);
      setError('');
    } catch (e) {
      setError(friendly(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    const online = () => setOffline(!navigator.onLine);
    window.addEventListener('online', online);
    window.addEventListener('offline', online);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', online);
    };
  }, []);
  const run = async (fn: () => Promise<void>, text: string) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await fn();
      setMessage(text);
      await refresh();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  const name = String(
    session.user.user_metadata.display_name || session.user.email || 'دوست همراه',
  );
  return (
    <Context.Provider
      value={{
        data,
        refresh,
        notify: setMessage,
        run,
        busy,
        acceptQuestion: (q) =>
          setData((d) => ({
            ...d,
            questions: [...d.questions.filter((row) => row.id !== q.id), q],
          })),
      }}
    >
      <div className="app-shell">
        <aside className={`sidebar ${menu ? 'open' : ''}`}>
          <Link to="/" className="logo-link" onClick={() => setMenu(false)}>
            <Logo />
          </Link>
          <span className="nav-label">فضای شخصی تو</span>
          <nav className="main-nav" onClick={() => setMenu(false)}>
            <NavLink to="/" end>
              <LibraryBig size={20} />
              کتابخانهٔ من<span className="nav-count">{fa(data.books.length)}</span>
            </NavLink>
            <NavLink to="/files">
              <FilesIcon size={20} />
              فایل‌های من
            </NavLink>
            <NavLink to="/backup">
              <Archive size={20} />
              پشتیبان‌گیری
            </NavLink>
            <NavLink to="/fonts">
              <Type size={20} />
              فونت و راهنمای نصب
            </NavLink>
          </nav>
          <div className="sidebar-note">
            <span className="note-decoration">
              <BookOpen size={22} />
            </span>
            <strong>یادگیری، قدم‌به‌قدم</strong>
            <p>اینجا قرار نیست همه‌چیز را بلد باشی؛ قرار است هر روز کمی بیشتر بدانی.</p>
            <span>برای هنرجویان و ذهن‌های کنجکاو</span>
          </div>
          <div className="sidebar-bottom">
            <ShieldCheck size={16} />
            <span>کتابخانه‌ای فقط برای خودت</span>
          </div>
        </aside>
        {menu && (
          <button
            className="sidebar-overlay"
            onClick={() => setMenu(false)}
            aria-label="بستن منو"
          />
        )}
        <div className="workspace">
          <header className="topbar">
            <div className="topbar-title">
              <button
                className="icon-button mobile-menu"
                aria-label="بازکردن منو"
                onClick={() => setMenu(!menu)}
              >
                <Menu size={22} />
              </button>
              <span>فضای یادگیری شخصی</span>
              <span className="topbar-date">
                {new Date().toLocaleDateString('fa-IR', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </span>
            </div>
            <div className="user-menu">
              <span className="avatar">{name.slice(0, 1)}</span>
              <span className="user-name">{name}</span>
              <button
                className="icon-button"
                aria-label="خروج از حساب"
                title="خروج از حساب"
                onClick={() =>
                  void run(async () => {
                    const { error } = await supabase.auth.signOut();
                    if (error) throw error;
                    navigate('/');
                  }, 'از حساب خارج شدید.')
                }
              >
                <LogOut size={18} />
              </button>
            </div>
          </header>
          <main className="main-content">
            {offline && (
              <div className="error" role="status">
                <WifiOff size={18} />
                اینترنت قطع است. متن فرم را نگه دار و پس از اتصال دوباره ذخیره کن.
              </div>
            )}
            {error && (
              <div className="error" role="alert">
                {error}
                <button className="text-button" onClick={() => void refresh()}>
                  <RefreshCw size={16} />
                  تلاش دوباره
                </button>
              </div>
            )}
            {message && (
              <div className="success" role="status">
                <CheckCircle2 size={17} />
                {message}
                <button
                  className="icon-button"
                  onClick={() => setMessage('')}
                  aria-label="بستن پیام"
                >
                  <X size={16} />
                </button>
              </div>
            )}
            {loading ? (
              <div className="loading">
                <span className="loader" />
                در حال دریافت کتابخانه از Supabase…
              </div>
            ) : (
              <Routes>
                <Route path="/" element={<LibraryPage />} />
                <Route path="/book/:id" element={<BookPage />} />
                <Route path="/lesson/:id" element={<LessonPage />} />
                <Route path="/preview/:entity/:id" element={<PreviewPage />} />
                <Route path="/files" element={<Files data={data} refresh={refresh} />} />
                <Route path="/backup" element={<BackupPage data={data} refresh={refresh} />} />
                <Route path="/fonts" element={<FontPage />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            )}
          </main>
          <footer className="app-footer">
            <span>دانوش · جایی برای پرسیدن، یادگرفتن و ساختن</span>
            <span>نسخهٔ اول · ورود دستی سؤال‌ها</span>
          </footer>
        </div>
      </div>
    </Context.Provider>
  );
}
export default function App() {
  useEffect(installPersianValidation, []);
  const [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (active) {
          if (error) setError(friendly(error));
          setSession(data.session);
          setReady(true);
        }
      })
      .catch((e) => {
        if (active) {
          setError(friendly(e));
          setReady(true);
        }
      });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, value) => {
      if (active) {
        setSession(value);
        setReady(true);
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
  if (!ready)
    return (
      <div className="loading full-loading">
        <Logo />
        <span className="loader" />
        در حال بررسی نشست…
      </div>
    );
  return (
    <HashRouter>
      {error && <div className="error">{error}</div>}
      {session ? <Shell key={session.user.id} session={session} /> : <Auth />}
    </HashRouter>
  );
}
