import { describe, it, expect } from 'vitest';
import {
  blankMarkers,
  canonicalBlankAnswer,
  displayQuestionText,
  insertBlank,
  removeBlank,
  reindexBlanks,
} from '../src/lib/blanks';
import { questionSchema, makeBackup, backupSchema } from '../src/lib/validation';
import { emptyLibrary } from '../src/lib/types';
const question = {
  kind: 'blank' as const,
  text: 'پایتخت [[1]] و [[2]]',
  answer: canonicalBlankAnswer(['ایران', 'تهران']),
  blank_answers: ['ایران', 'تهران'],
  choices: [],
  correct_index: null,
  explanation: '',
  source_page: null,
};
describe('structured blanks', () => {
  it('inserts a selected answer and preserves plain text including HTML', () => {
    const r = insertBlank('نام <b>ایران</b>', [], 7, 12);
    expect(r.answers).toEqual(['ایران']);
    expect(r.text).toBe('نام <b>[[1]]</b>');
  });
  it('inserts before an existing blank and keeps answer correspondence', () => {
    const r = insertBlank('اول و [[1]]', ['دوم'], 0, 3);
    expect(r.text).toBe('[[1]] و [[2]]');
    expect(r.answers).toEqual(['اول', 'دوم']);
  });
  it('removes explicitly, restores the original answer, renumbers', () => {
    expect(removeBlank('[[1]] و [[2]]', ['ایران', 'تهران'], 0)).toEqual({
      text: 'ایران و [[1]]',
      answers: ['تهران'],
    });
  });
  it('reorders by sentence position without changing answer associations', () => {
    expect(reindexBlanks('[[2]] و [[1]]', ['یک', 'دو'])).toEqual({
      text: '[[1]] و [[2]]',
      answers: ['دو', 'یک'],
    });
  });
  it('does not reinterpret duplicate or unknown manually edited markers', () => {
    for (const text of ['[[1]] [[1]]', '[[3]]'])
      expect(reindexBlanks(text, ['یک', 'دو'])).toEqual({ text, answers: ['یک', 'دو'] });
  });
  it('rejects splitting a token and excessive slots', () => {
    expect(() => insertBlank('[[1]]', ['یک'], 2, 2)).toThrow();
    expect(() => insertBlank('', Array(20).fill('x'), 0, 0)).toThrow();
  });
  it('validates a pair and renders numbered dotted blanks, never markers', () => {
    expect(questionSchema.safeParse(question).success).toBe(true);
    expect(blankMarkers(question.text)).toEqual([1, 2]);
    expect(displayQuestionText(question)).toBe('پایتخت ………… (۱) و ………… (۲)');
  });
  it.each([
    { blank_answers: [''] },
    { kind: 'written' },
    { text: '[[2]] [[1]]' },
    { text: '[[01]] [[2]]' },
    { text: '[[1]]' },
    { answer: 'mismatch' },
    { blank_answers: Array(21).fill('a') },
  ])('rejects malformed structure %j', (patch) =>
    expect(questionSchema.safeParse({ ...question, ...patch }).success).toBe(false),
  );
  it('preserves old free-text blank questions', () => {
    const { blank_answers, ...legacy } = question;
    void blank_answers;
    expect(
      questionSchema.safeParse({ ...legacy, text: 'جمله ___', answer: 'پاسخ قدیمی' }).success,
    ).toBe(true);
    expect(displayQuestionText({ ...legacy, text: 'جمله ___' })).toBe('جمله ___');
  });
  it('writes v2, restores v1 defaults without modifying the input', () => {
    expect(makeBackup(emptyLibrary).version).toBe(2);
    const legacy = {
      version: 1,
      exported_at: new Date().toISOString(),
      books: [
        {
          title: 'old',
          subject: '',
          grade: '',
          academic_year: '',
          publisher: '',
          edition: '',
          lessons: [],
        },
      ],
    };
    const parsed = backupSchema.parse(legacy);
    expect(parsed.books[0].teacher_name).toBe('');
    expect(legacy.books[0]).not.toHaveProperty('teacher_name');
  });
});

describe('new backup and editable export metadata', () => {
  it('round-trips teacher, slot answers, dates, and legacy lesson pages without credentials', async () => {
    const { makeDocx, buildContent } = await import('../src/lib/export');
    const { unzipSync, strFromU8 } = await import('fflate');
    const now = new Date().toISOString(),
      owned = { id: 'b', position: 0, user_id: 'not-exported', created_at: now, updated_at: now };
    const book = {
      ...owned,
      title: 'کتاب ساختگی',
      subject: '',
      grade: '',
      academic_year: '',
      publisher: '',
      edition: '',
      teacher_name: 'دبیر آزمایشی',
    };
    const lesson = { ...owned, id: 'l', book_id: 'b', title: 'درس ساختگی', pages: 'old pages' };
    const q = { ...owned, ...question, id: 'q', lesson_id: 'l' };
    const backup = makeBackup({ books: [book], lessons: [lesson], questions: [q], files: [] });
    expect(backupSchema.parse(backup)).toEqual(backup);
    expect(backup.books[0].lessons[0].pages).toBe('old pages');
    expect(JSON.stringify(backup)).not.toContain('not-exported');
    const bytes = new Uint8Array(
      await (await makeDocx(buildContent(book, [lesson], [q]))).arrayBuffer(),
    );
    const files = unzipSync(bytes),
      xml = strFromU8(files['word/document.xml']);
    expect(xml).toContain('دبیر: دبیر آزمایشی');
    expect(xml).toContain('………… (۱)');
    expect(xml).toContain('۲) تهران');
    expect(xml).not.toContain('[[1]]');
  });
});
