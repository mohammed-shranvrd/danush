import { useState, useEffect, useRef, type FormEvent } from 'react';
import {
  Plus,
  ArrowUp,
  ArrowDown,
  Trash2,
  Save,
  X,
  TextCursorInput,
  Zap,
  ChevronDown,
} from 'lucide-react';
import type { Book, Lesson, Question, QuestionInput, Kind } from '../lib/types';
import { kindLabel, labels, fa } from '../lib/types';
import { validateQuestion, titleSchema } from '../lib/validation';
import { friendly } from '../lib/supabase';
import { Modal } from './ui';
import {
  canonicalBlankAnswer,
  displayQuestionText,
  insertBlank,
  reindexBlanks,
  removeBlank,
  MAX_BLANKS,
} from '../lib/blanks';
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
          ['teacher_name', 'نام دبیر', false],
        ] as const)
      : ([['title', 'عنوان درس', true]] as const);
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
  blank_answers: [],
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
  mode = 'modal',
  nextNumber = 1,
}: {
  initial?: Question;
  bookTitle: string;
  lessonTitle: string;
  onClose: () => void;
  onSave: (value: QuestionInput, id?: string) => Promise<void>;
  mode?: 'inline' | 'modal';
  nextNumber?: number;
}) {
  const [value, setValue] = useState<QuestionInput>(() =>
    initial
      ? {
          text: initial.text,
          kind: initial.kind,
          answer: initial.answer,
          choices: [...initial.choices],
          blank_answers: [...(initial.blank_answers || [])],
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
    [source, setSource] = useState(initial?.source_page?.toString() || ''),
    [keepPage, setKeepPage] = useState(true),
    [structured, setStructured] = useState(
      !(initial?.kind === 'blank' && !initial.blank_answers?.length),
    );
  const textRef = useRef<HTMLTextAreaElement>(null),
    busyRef = useRef(false);
  const inline = mode === 'inline',
    answers = value.blank_answers || [];
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    const guard = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest('a');
      if (!anchor || anchor.download || anchor.target === '_blank' || anchor.href === location.href)
        return;
      if (
        busyRef.current ||
        (dirty && !confirm('این سؤال هنوز ذخیره نشده است. از این صفحه خارج می‌شوی؟'))
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', handler);
    document.addEventListener('click', guard, true);
    return () => {
      window.removeEventListener('beforeunload', handler);
      document.removeEventListener('click', guard, true);
    };
  }, [dirty]);
  const change = (patch: Partial<QuestionInput>) => {
    setValue((v) => ({ ...v, ...patch }));
    setDirty(true);
    setSuccess('');
  };
  const close = () => {
    if (!busyRef.current && (!dirty || confirm('متن این سؤال هنوز ذخیره نشده است. خارج می‌شوید؟')))
      onClose();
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
  function textChange(text: string) {
    if (value.kind === 'blank' && structured) {
      const result = reindexBlanks(text, answers);
      change({ text: result.text, blank_answers: result.answers });
    } else change({ text });
  }
  function addBlank() {
    try {
      const el = textRef.current;
      const result = insertBlank(
        value.text,
        answers,
        el?.selectionStart ?? value.text.length,
        el?.selectionEnd ?? value.text.length,
      );
      change({ text: result.text, blank_answers: result.answers });
      setError('');
      requestAnimationFrame(() => {
        el?.focus({ preventScroll: true });
        el?.setSelectionRange(result.caret, result.caret);
      });
    } catch (e) {
      setError(friendly(e));
    }
  }
  async function save(next: boolean) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      if (source && !/^[1-9]\d*$/.test(source))
        throw new Error('شمارهٔ صفحه باید یک عدد صحیح مثبت با ارقام لاتین باشد.');
      if (value.kind === 'blank' && structured && !answers.length)
        throw new Error('با دکمهٔ «درج جای‌خالی»، حداقل یک جای‌خالی در متن مشخص کن.');
      const input = {
        ...value,
        answer:
          value.kind === 'blank' && answers.length ? canonicalBlankAnswer(answers) : value.answer,
        source_page: source ? Number(source) : null,
      };
      const data = validateQuestion(input);
      await onSave(data, id);
      setDirty(false);
      if (next) {
        setValue(blank(value.kind));
        if (!keepPage) setSource('');
        setId(undefined);
        setStructured(true);
        setSuccess('سؤال ذخیره شد؛ جای سؤال بعدی آماده است.');
        requestAnimationFrame(() => textRef.current?.focus({ preventScroll: true }));
      } else onClose();
    } catch (e) {
      setError(friendly(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  const content = (
    <>
      <div className="context-chip">
        {bookTitle}
        <span>/</span>
        {lessonTitle}
        {inline && <strong>سؤال {fa(nextNumber)}</strong>}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(inline);
        }}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            if (e.currentTarget.reportValidity()) void save(inline);
          }
          if (e.altKey && e.code === 'KeyB' && value.kind === 'blank' && structured) {
            e.preventDefault();
            addBlank();
          }
        }}
      >
        <fieldset disabled={busy}>
          <div className="composer-type">
            <label>
              نوع سؤال
              <select
                value={value.kind}
                onChange={(e) => {
                  const kind = e.target.value as Kind;
                  change({
                    kind,
                    text: displayQuestionText(value),
                    choices: kind === 'test' ? ['', ''] : [],
                    correct_index: null,
                    answer: '',
                    blank_answers: [],
                  });
                  setStructured(true);
                }}
              >
                {Object.entries(kindLabel).map(([kind, title]) => (
                  <option value={kind} key={kind}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <p>
              {value.kind === 'blank'
                ? 'جمله را بنویس، واژه را انتخاب کن و جای‌خالی بساز.'
                : value.kind === 'test'
                  ? 'گزینه‌ها را بنویس و دایرهٔ پاسخ صحیح را بزن.'
                  : 'پرسش و پاسخ را در دو کادر بنویس؛ همین.'}
            </p>
          </div>
          <label>
            متن سؤال
            <textarea
              ref={textRef}
              required
              rows={inline ? 3 : 4}
              maxLength={20000}
              value={value.text}
              onChange={(e) => textChange(e.target.value)}
              autoFocus={!inline}
              placeholder={
                value.kind === 'blank'
                  ? 'جمله را بنویس؛ می‌توانی کلمهٔ پاسخ را انتخاب و به جای‌خالی تبدیل کنی…'
                  : 'پرسشت را اینجا بنویس…'
              }
            />
          </label>
          {value.kind === 'blank' && structured && (
            <section className="blank-workbench" aria-label="قالب جای‌خالی">
              <div className="blank-toolbar">
                <button
                  type="button"
                  className="secondary"
                  disabled={answers.length >= MAX_BLANKS}
                  onClick={addBlank}
                >
                  <TextCursorInput size={18} />
                  درج جای‌خالی
                </button>
                <span>
                  {fa(answers.length)} جای‌خالی <span dir="ltr">· Alt+B</span>
                </span>
              </div>
              <p className="subtle small">
                محل نشانگر را انتخاب کن؛ یا یک واژه را انتخاب کن تا خودش پاسخ همان جای‌خالی شود.
                علامت‌های [[1]] فقط راهنمای ویرایش‌اند؛ در خروجی به خط‌چین تبدیل می‌شوند.
              </p>
              {!!answers.length && (
                <>
                  <div className="blank-preview">
                    <span>نمایش سؤال برای دانش‌آموز</span>
                    <p className="preserve">{displayQuestionText(value)}</p>
                  </div>
                  <div className="blank-answers">
                    {answers.map((answer, i) => (
                      <div className="blank-answer-row" key={i}>
                        <label>
                          پاسخ جای‌خالی {fa(i + 1)}
                          <input
                            value={answer}
                            required
                            maxLength={20000}
                            placeholder={`پاسخ شمارهٔ ${fa(i + 1)}`}
                            onChange={(e) =>
                              change({
                                blank_answers: answers.map((a, j) =>
                                  j === i ? e.target.value : a,
                                ),
                              })
                            }
                          />
                        </label>
                        <button
                          type="button"
                          className="icon-button danger-text"
                          aria-label={`حذف جای‌خالی ${fa(i + 1)}`}
                          title="حذف جای‌خالی و برگرداندن پاسخ به جمله"
                          onClick={() => {
                            const result = removeBlank(value.text, answers, i);
                            change({ text: result.text, blank_answers: result.answers });
                          }}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}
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
                    maxLength={20000}
                    value={choice}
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
          ) : value.kind === 'written' || !structured ? (
            <>
              <label>
                پاسخ
                <textarea
                  required
                  rows={inline ? 3 : 4}
                  maxLength={20000}
                  value={value.answer}
                  onChange={(e) => change({ answer: e.target.value })}
                  placeholder="پاسخ کامل را بنویس…"
                />
              </label>
              {value.kind === 'blank' && (
                <div className="notice">
                  این سؤال با قالب قبلی ذخیره شده و پاسخ آن حفظ شده است.{' '}
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      if (
                        confirm(
                          'برای تبدیل، جای‌خالی‌ها و پاسخ‌هایشان را دوباره مشخص می‌کنی؟ نسخهٔ ذخیره‌شده تا زمان ذخیرهٔ جدید تغییر نمی‌کند.',
                        )
                      ) {
                        setStructured(true);
                        change({ blank_answers: [], answer: '' });
                      }
                    }}
                  >
                    تبدیل به قالب شماره‌دار
                  </button>
                </div>
              )}
            </>
          ) : null}
          <details
            className="composer-details"
            open={!!initial?.explanation || !!initial?.source_page || undefined}
          >
            <summary>
              <ChevronDown size={16} />
              توضیح پاسخ و صفحهٔ منبع <span className="optional">(اختیاری)</span>
            </summary>
            <div className="form-grid">
              <label className="full">
                توضیح پاسخ
                <textarea
                  rows={2}
                  maxLength={20000}
                  value={value.explanation}
                  onChange={(e) => change({ explanation: e.target.value })}
                />
              </label>
              <label>
                صفحهٔ منبع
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
                  placeholder="مثلاً 12"
                />
              </label>
              {inline && (
                <label className="keep-page">
                  <input
                    type="checkbox"
                    checked={keepPage}
                    onChange={(e) => setKeepPage(e.target.checked)}
                  />
                  صفحه برای سؤال بعدی حفظ شود
                </label>
              )}
            </div>
          </details>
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
        <div className={`modal-actions ${inline ? 'composer-actions' : 'sticky-actions'}`}>
          <button className="primary" disabled={busy}>
            <Save size={16} />
            {busy ? 'در حال ذخیره…' : inline ? 'ذخیره و سؤال بعدی' : 'ذخیرهٔ سؤال'}
          </button>
          {inline ? (
            <button
              className="secondary"
              type="button"
              disabled={busy}
              onClick={(e) => {
                if (e.currentTarget.form?.reportValidity()) void save(false);
              }}
            >
              ذخیره و بستن
            </button>
          ) : (
            !id && (
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={(e) => {
                  if (e.currentTarget.form?.reportValidity()) void save(true);
                }}
              >
                ذخیره و سؤال بعدی
              </button>
            )
          )}
          <button type="button" className="text-button" disabled={busy} onClick={close}>
            {dirty ? 'کنارگذاشتن تغییرها' : 'بستن'}
          </button>
          {inline && (
            <span className="keyboard-hint" dir="ltr">
              Ctrl + Enter
            </span>
          )}
        </div>
        <p className="subtle small draft-status">
          {dirty
            ? 'تغییرهای این فرم هنوز ذخیره نشده‌اند.'
            : 'فقط پس از تأیید سرور، سؤال ذخیره و فرم بعدی آماده می‌شود.'}
        </p>
      </form>
    </>
  );
  return inline ? (
    <section className="quick-composer" aria-label="میز ثبت سریع سؤال">
      <header className="composer-heading">
        <span className="composer-emblem">
          <Zap size={21} />
        </span>
        <div>
          <h2>میز ثبت سریع سؤال</h2>
          <p>بنویس، ذخیره کن، بعدی؛ بدون باز و بسته‌کردن پنجره‌ها.</p>
        </div>
        <button
          className="icon-button"
          onClick={close}
          disabled={busy}
          aria-label="بستن میز ثبت سؤال"
        >
          <X size={20} />
        </button>
      </header>
      {content}
    </section>
  ) : (
    <Modal title={id ? 'ویرایش سؤال' : 'سؤال تازه، یک قدم جلوتر'} onClose={close}>
      {content}
    </Modal>
  );
}
