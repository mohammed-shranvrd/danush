import { describe, it, expect } from 'vitest';
import { questionSchema, backupSchema, makeBackup } from '../src/lib/validation';
import { emptyLibrary, ordered, answerText, type QuestionInput } from '../src/lib/types';
import { buildContent, makeDocx, validatePdf } from '../src/lib/export';
import { unzipSync, strFromU8 } from 'fflate';
import { writeFileSync, mkdirSync } from 'node:fs';
const q: QuestionInput = {
  text: 'پرسش‌های درس اول: گزینهٔ صحیح را مشخص کنید. این نمونه، نیم‌فاصله و حروف پ، چ، ژ، گ، ک و ی را بررسی می‌کند.\nEnglish 123 و ۱۲۳؛ آیا می‌دانید؟',
  kind: 'written',
  answer: 'پاسخ چندخطی\nخط دوم',
  explanation: 'توضیح پاسخ',
  choices: [],
  correct_index: null,
  source_page: 12,
};
const now = new Date().toISOString();
const owned = { id: 'b', user_id: 'u', created_at: now, updated_at: now, position: 0 };
const book = {
  ...owned,
  title: 'کتاب آزمایشی مصنوعی',
  subject: 'آزمون قلم',
  grade: 'دوازدهم',
  academic_year: '',
  publisher: '',
  edition: '',
};
const lesson = { ...owned, id: 'l', book_id: 'b', title: 'درس اول', pages: '۱۲–۱۴' };
const question = { ...owned, id: 'q', lesson_id: 'l', ...q };
describe('question validation', () => {
  it('preserves exact text and multiline answers', () =>
    expect(questionSchema.parse(q)).toEqual(q));
  it.each(['written', 'blank'] as const)('rejects missing %s answer', (kind) =>
    expect(questionSchema.safeParse({ ...q, kind, answer: ' \n ' }).success).toBe(false),
  );
  it.each([0, -1, 1.5, NaN])('rejects invalid source page %s', (source_page) =>
    expect(questionSchema.safeParse({ ...q, source_page }).success).toBe(false),
  );
  it.each([2, 3, 4, 5, 6])('accepts %i choices and a correct index', (n) =>
    expect(
      questionSchema.safeParse({
        ...q,
        kind: 'test',
        answer: '',
        choices: Array.from({ length: n }, (_, i) => 'گزینه ' + i),
        correct_index: n - 1,
      }).success,
    ).toBe(true),
  );
  it.each([0, 1, 7])('rejects %i choices', (n) =>
    expect(
      questionSchema.safeParse({
        ...q,
        kind: 'test',
        choices: Array(n).fill('گزینه'),
        correct_index: 0,
      }).success,
    ).toBe(false),
  );
  it.each([null, -1, 2, 1.5])('rejects correct index %s', (correct_index) =>
    expect(
      questionSchema.safeParse({ ...q, kind: 'test', choices: ['الف', 'ب'], correct_index })
        .success,
    ).toBe(false),
  );
  it('rejects whitespace-only options', () =>
    expect(
      questionSchema.safeParse({ ...q, kind: 'test', choices: ['الف', ' '], correct_index: 0 })
        .success,
    ).toBe(false));
  it('does not execute or rewrite HTML', () =>
    expect(questionSchema.parse({ ...q, text: '<script>alert(1)</script>' }).text).toBe(
      '<script>alert(1)</script>',
    ));
  it('test answer is always the selected option', () =>
    expect(answerText({ ...q, kind: 'test', choices: ['نه', 'بله'], correct_index: 1 })).toBe(
      'ب — بله',
    ));
});
describe('backup and output', () => {
  const library = { ...emptyLibrary, books: [book], lessons: [lesson], questions: [question] };
  it('exports only data fields; no ownership, credentials or paths', () => {
    const b = makeBackup(library);
    expect(backupSchema.safeParse(b).success).toBe(true);
    const text = JSON.stringify(b);
    for (const key of ['user_id', 'storage_path', 'access_token', 'signedUrl'])
      expect(text).not.toContain(key);
  });
  it('rejects unknown root, missing answer, invalid versions and malformed hierarchy', () => {
    const b = makeBackup(library);
    expect(backupSchema.safeParse({ ...b, access_token: 'secret' }).success).toBe(false);
    expect(backupSchema.safeParse({ ...b, version: 3 }).success).toBe(false);
    b.books[0].lessons[0].questions[0].answer = '';
    expect(backupSchema.safeParse(b).success).toBe(false);
    expect(backupSchema.safeParse({ version: 1, books: [{}] }).success).toBe(false);
  });
  it('orders deterministically without mutating source', () => {
    const a = [
      { id: 'b', position: 2 },
      { id: 'a', position: 0 },
    ];
    expect(ordered(a)[0].id).toBe('a');
    expect(a[0].id).toBe('b');
  });
  it('refuses empty and unanswered output', () => {
    expect(() => buildContent(book, [lesson], [])).toThrow();
    expect(() => buildContent(book, [lesson], [{ ...question, answer: '' }])).toThrow();
  });
  it('creates real editable OOXML with bidi paragraphs, RTL runs, cs font and real styles', async () => {
    const blob = await makeDocx(buildContent(book, [lesson], [question]));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(bytes.slice(0, 2)).toEqual(new Uint8Array([80, 75]));
    const files = unzipSync(bytes);
    const xml = strFromU8(files['word/document.xml']),
      styles = strFromU8(files['word/styles.xml']);
    expect(xml).toContain('<w:bidi');
    expect(xml).toContain('<w:rtl');
    expect(xml).toContain('w:cs="Lahzeh"');
    expect(xml).toContain('w:ascii="Lahzeh"');
    for (const family of ['Lahzeh Black', 'Lahzeh Bold', 'Lahzeh SemiBold'])
      expect(xml).toContain(`w:cs="${family}"`);
    expect(styles).toContain('Lahzeh ExtraLight');
    for (const id of ['Title', 'Heading1', 'Heading2']) {
      const style = styles.match(
        new RegExp(`<w:style[^>]*w:styleId="${id}"[^>]*>[\\s\\S]*?</w:style>`),
      )?.[0];
      expect(style).toContain('<w:b w:val="false"/>');
    }
    expect(xml).toContain('w:w="11906"');
    expect(xml).toContain('w:h="16838"');
    expect(xml).toContain('<w:keepNext');
    expect(xml).toContain('<w:br');
    expect(xml).toContain(q.answer.split('\n')[0]);
    expect(styles).toContain('w:styleId="Answer"');
    expect(styles).toContain('w:styleId="Heading1"');
    mkdirSync('artifacts', { recursive: true });
    writeFileSync('artifacts/docx-probe.docx', bytes);
  });
  it('rejects non-PDF uploads and accepts basic PDF structure only', async () => {
    await expect(validatePdf(new File(['bad'], 'bad.pdf'))).rejects.toThrow();
    await expect(validatePdf(new File(['%PDF-1.7\n%%EOF'], 'test.pdf'))).resolves.toBeUndefined();
  });
});
