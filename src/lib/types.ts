export interface Owned {
  id: string;
  user_id: string;
  created_at: string;
}
export interface Book extends Owned {
  title: string;
  subject: string;
  grade: string;
  academic_year: string;
  publisher: string;
  teacher_name?: string;
  edition: string;
  position: number;
  updated_at: string;
}
export interface Lesson extends Owned {
  book_id: string;
  title: string;
  pages: string;
  position: number;
  updated_at: string;
}
export type Kind = 'test' | 'written' | 'blank';
export interface QuestionInput {
  text: string;
  kind: Kind;
  answer: string;
  choices: string[];
  blank_answers?: string[];
  correct_index: number | null;
  explanation: string;
  source_page: number | null;
}
export interface Question extends Owned, QuestionInput {
  lesson_id: string;
  position: number;
  updated_at: string;
}
export interface ExportFile extends Owned {
  name: string;
  format: 'docx' | 'pdf';
  book_title: string;
  lesson_title: string | null;
  storage_path: string;
  size: number;
}
export interface Library {
  books: Book[];
  lessons: Lesson[];
  questions: Question[];
  files: ExportFile[];
}
export const emptyLibrary: Library = { books: [], lessons: [], questions: [], files: [] };
export const labels = ['الف', 'ب', 'ج', 'د', 'هـ', 'و'];
export const kindLabel: Record<Kind, string> = {
  test: 'چهارگزینه‌ای / تستی',
  written: 'تشریحی',
  blank: 'جای‌خالی',
};
export const fa = (n: number) => n.toLocaleString('fa-IR');
export const ordered = <T extends { position: number; id: string }>(rows: T[]) =>
  [...rows].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
export const answerText = (q: QuestionInput) =>
  q.kind === 'blank' && q.blank_answers?.length
    ? q.blank_answers.map((answer, i) => `${fa(i + 1)}) ${answer}`).join('\n')
    : q.kind === 'test'
      ? `${labels[q.correct_index!]} — ${q.choices[q.correct_index!]}`
      : q.answer;
