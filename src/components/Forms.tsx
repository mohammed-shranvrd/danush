import { useState, useEffect, type FormEvent } from 'react';
import { Plus, ArrowUp, ArrowDown, Trash2, Save } from 'lucide-react';
import type { Book, Lesson, Question, QuestionInput, Kind } from '../lib/types';
import { kindLabel, labels } from '../lib/types';
import { validateQuestion, titleSchema } from '../lib/validation';
import { friendly } from '../lib/supabase';
import { Modal } from './ui';
export function EntityForm({
  entity,
  initial,
  onClose,
  onSave,
}: {
  entity: 'book' | 'lesson';
  initial?: Book | Lesson;
  onClose: () => void;
  onSave: (value: Record<string, string>) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [dirty, setDirty] = useState(false);
  const fields =
    entity === 'book'
      ? ([
          ['title', 'نام کتاب', true],
          ['subject', 'موضوع یا رشته', false],
          ['grade', 'پایه', false],
          ['academic_year', 'سال تحصیلی', false],
          ['publisher', 'ناشر', false],
          ['edition', 'نوبت چاپ', false],
        ] as const)
      : ([
          ['title', 'عنوان درس', true],
          ['pages', 'صفحه یا بازهٔ صفحه', false],
        ] as const);
  const close = () => {
    if (!busy && (!dirty || confirm('تغییرهای ذخیره‌نشده کنار گذاشته شوند؟'))) onClose();
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      const values = Object.fromEntries(fields.map(([key]) => [key, String(f.get(key) || '')]));
      if (!titleSchema.safeParse(values.title).success)
        throw new Error('عنوان را کامل وارد کنید (حداکثر ۳۰۰ نویسه).');
      await onSave(values);
      setDirty(false);
      onClose();
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={`${initial ? 'ویرایش' : 'افزودن'} ${entity === 'book' ? 'کتاب' : 'درس'}`}
      onClose={close}
    >
      <form onSubmit={submit} onChange={() => setDirty(true)}>
        <div className="form-grid">
          {fields.map(([key, label, required]) => (
            <label key={key} className={key === 'title' ? 'full' : ''}>
              {label}
              {!required && <span className="optional"> (اختیاری)</span>}
              <input
                name={key}
                required={required}
                maxLength={key === 'title' ? 300 : 1000}
                defaultValue={
                  initial && key in initial
                    ? String((initial as unknown as Record<string, unknown>)[key])
                    : ''
                }
                autoFocus={key === 'title'}
              />
            </label>
          ))}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button disabled={busy} className="primary">
            <Save size={17} />
            {busy ? 'در حال ذخیره…' : 'ذخیره'}
          </button>
          <button type="button" disabled={busy} className="secondary" onClick={close}>
            انصراف
          </button>
        </div>
      </form>
    </Modal>
  );
}
const blank = (kind: Kind = 'written'): QuestionInput => ({
  text: '',
  kind,
  answer: '',
  choices: kind === 'test' ? ['', ''] : [],
  correct_index: null,
  explanation: '',
  source_page: null,
});
export function QuestionForm({
  initial,
  bookTitle,
  lessonTitle,
  onClose,
  onSave,
}: {
  initial?: Question;
  bookTitle: string;
  lessonTitle: string;
  onClose: () => void;
  onSave: (value: QuestionInput, id?: string) => Promise<void>;
}) {
  const [value, setValue] = useState<QuestionInput>(() =>
    initial
      ? {
          text: initial.text,
          kind: initial.kind,
          answer: initial.answer,
          choices: [...initial.choices],
          correct_index: initial.correct_index,
          explanation: initial.explanation,
          source_page: initial.source_page,
        }
      : blank(),
  );
  const [id, setId] = useState(initial?.id),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [dirty, setDirty] = useState(false),
    [source, setSource] = useState(initial?.source_page?.toString() || '');
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);
  const change = (patch: Partial<QuestionInput>) => {
    setValue((v) => ({ ...v, ...patch }));
    setDirty(true);
    setSuccess('');
  };
  const close = () => {
    if (!busy && (!dirty || confirm('متن این سؤال هنوز ذخیره نشده است. خارج می‌شوید؟'))) onClose();
  };
  function moveChoice(i: number, d: number) {
    const choices = [...value.choices],
      to = i + d;
    [choices[i], choices[to]] = [choices[to], choices[i]];
    let correct = value.correct_index;
    if (correct === i) correct = to;
    else if (correct === to) correct = i;
    change({ choices, correct_index: correct });
  }
  function removeChoice(i: number) {
    change({
      choices: value.choices.filter((_, j) => j !== i),
      correct_index:
        value.correct_index === i
          ? null
          : value.correct_index !== null && value.correct_index > i
            ? value.correct_index - 1
            : value.correct_index,
    });
  }
  async function save(next: boolean) {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      if (source && !/^[1-9]\d*$/.test(source))
        throw new Error('شمارهٔ صفحه باید یک عدد صحیح مثبت با ارقام لاتین باشد.');
      const data = validateQuestion({ ...value, source_page: source ? Number(source) : null });
      await onSave(data, id);
      setDirty(false);
      if (next) {
        setValue(blank(value.kind));
        setSource('');
        setId(undefined);
        setSuccess('سؤال ذخیره شد؛ سؤال بعدی را بنویس.');
        document.getElementById('question-text')?.focus();
      } else onClose();
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={id ? 'ویرایش سؤال' : 'سؤال تازه، یک قدم جلوتر'} onClose={close}>
      <div className="context-chip">
        {bookTitle}
        <span>/</span>
        {lessonTitle}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(false);
        }}
      >
        <fieldset disabled={busy}>
          <label>
            نوع سؤال
            <select
              value={value.kind}
              onChange={(e) => {
                const k = e.target.value as Kind;
                change({
                  kind: k,
                  choices: k === 'test' ? ['', ''] : [],
                  correct_index: null,
                  answer: '',
                });
              }}
            >
              {Object.entries(kindLabel).map(([k, t]) => (
                <option value={k} key={k}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            متن سؤال
            <textarea
              id="question-text"
              required
              maxLength={20000}
              rows={4}
              value={value.text}
              onChange={(e) => change({ text: e.target.value })}
              autoFocus
              placeholder="پرسشت را اینجا بنویس…"
            />
          </label>
          {value.kind === 'test' ? (
            <fieldset className="choices">
              <legend>
                گزینه‌ها و پاسخ صحیح <span className="optional">(۲ تا ۶ گزینه)</span>
              </legend>
              <p className="subtle small">دایرهٔ کنار گزینهٔ درست را انتخاب کن.</p>
              {value.choices.map((choice, i) => (
                <div className="choice-input" key={i}>
                  <label className="radio-label">
                    <input
                      type="radio"
                      name="correct"
                      checked={value.correct_index === i}
                      onChange={() => change({ correct_index: i })}
                      aria-label={`گزینهٔ صحیح ${labels[i]}`}
                    />
                    {labels[i]}
                  </label>
                  <input
                    aria-label={`متن گزینهٔ ${labels[i]}`}
                    required
                    value={choice}
                    maxLength={20000}
                    onChange={(e) =>
                      change({
                        choices: value.choices.map((c, j) => (j === i ? e.target.value : c)),
                      })
                    }
                  />
                  <div className="choice-actions">
                    <button
                      type="button"
                      className="icon-button"
                      disabled={i === 0}
                      onClick={() => moveChoice(i, -1)}
                      aria-label={`گزینهٔ ${labels[i]} به بالا`}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      disabled={i === value.choices.length - 1}
                      onClick={() => moveChoice(i, 1)}
                      aria-label={`گزینهٔ ${labels[i]} به پایین`}
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-button danger-text"
                      disabled={value.choices.length <= 2}
                      onClick={() => removeChoice(i)}
                      aria-label={`حذف گزینهٔ ${labels[i]}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="text-button"
                disabled={value.choices.length >= 6}
                onClick={() => change({ choices: [...value.choices, ''] })}
              >
                <Plus size={16} />
                افزودن گزینه
              </button>
            </fieldset>
          ) : (
            <label>
              پاسخ{' '}
              {value.kind === 'blank' && (
                <span className="optional">(پاسخ یک یا چند جای‌خالی)</span>
              )}
              <textarea
                required
                rows={4}
                maxLength={20000}
                value={value.answer}
                onChange={(e) => change({ answer: e.target.value })}
                placeholder="پاسخ کامل را بنویس…"
              />
            </label>
          )}
          <div className="form-grid">
            <label className="full">
              توضیح پاسخ <span className="optional">(اختیاری)</span>
              <textarea
                rows={2}
                maxLength={20000}
                value={value.explanation}
                onChange={(e) => change({ explanation: e.target.value })}
              />
            </label>
            <label>
              صفحهٔ منبع <span className="optional">(اختیاری)</span>
              <input
                type="number"
                min="1"
                max="2147483647"
                step="1"
                value={source}
                onChange={(e) => {
                  setSource(e.target.value);
                  setDirty(true);
                }}
                placeholder="مثلاً ۱۲"
              />
            </label>
          </div>
        </fieldset>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {success && (
          <p className="success" role="status">
            {success}
          </p>
        )}
        <div className="modal-actions sticky-actions">
          <button className="primary" disabled={busy}>
            <Save size={16} />
            {busy ? 'در حال ذخیره…' : 'ذخیرهٔ سؤال'}
          </button>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => {
              const form = document.getElementById('question-text')?.closest('form');
              if (form?.reportValidity()) void save(true);
            }}
          >
            ذخیره و سؤال بعدی
          </button>
          <button type="button" className="text-button" disabled={busy} onClick={close}>
            بستن
          </button>
        </div>
        <p className="subtle small">
          {dirty
            ? 'تغییرهای این فرم هنوز ذخیره نشده‌اند.'
            : 'سؤال فقط پس از تأیید سرور ذخیره می‌شود.'}
        </p>
      </form>
    </Modal>
  );
}
