import type { Paragraph as DocxParagraph } from 'docx';
import type { Book, Lesson, Question } from './types';
import { answerText, fa, labels, ordered } from './types';
import { validateQuestion } from './validation';
export interface ExportContent {
  book: Book;
  lessons: { lesson: Lesson; questions: Question[] }[];
}
export function buildContent(book: Book, lessons: Lesson[], questions: Question[]): ExportContent {
  const groups = ordered(lessons).map((lesson) => ({
    lesson,
    questions: ordered(questions.filter((q) => q.lesson_id === lesson.id)),
  }));
  const all = groups.flatMap((g) => g.questions);
  if (!all.length) throw new Error('برای خروجی، ابتدا حداقل یک سؤال پاسخ‌دار ثبت کنید.');
  all.forEach((q) =>
    validateQuestion({
      text: q.text,
      kind: q.kind,
      answer: q.answer,
      choices: q.choices,
      correct_index: q.correct_index,
      source_page: q.source_page,
      explanation: q.explanation,
    }),
  );
  return { book, lessons: groups };
}
export async function waitForFonts() {
  await Promise.all([
    document.fonts.load('400 16px Vazirmatn'),
    document.fonts.load('700 16px Vazirmatn'),
  ]);
  await document.fonts.ready;
  if (!document.fonts.check('400 16px Vazirmatn') || !document.fonts.check('700 16px Vazirmatn'))
    throw new Error('فونت بارگذاری نشد. اتصال و فایل‌های فونت را بررسی کنید.');
}
export async function makeDocx(content: ExportContent): Promise<Blob> {
  const { AlignmentType, Document, Packer, Paragraph, TextRun } = await import('docx');
  const para = (text: string, style: string, keepNext = false) =>
    new Paragraph({
      style,
      bidirectional: true,
      alignment: AlignmentType.RIGHT,
      keepNext,
      keepLines: true,
      spacing: { after: 140, line: 340 },
      children: text.split('\n').map(
        (line, i) =>
          new TextRun({
            text: line,
            break: i ? 1 : 0,
            rightToLeft: true,
            language: { value: 'fa-IR', bidirectional: 'fa-IR' },
            font: {
              ascii: 'Vazirmatn',
              hAnsi: 'Vazirmatn',
              cs: 'Vazirmatn',
              eastAsia: 'Vazirmatn',
            },
          }),
      ),
    });
  const children: DocxParagraph[] = [para(content.book.title, 'Title', true)];
  const meta = [content.book.subject, content.book.grade, content.book.academic_year]
    .filter(Boolean)
    .join(' · ');
  if (meta) children.push(para(meta, 'Normal', true));
  for (const { lesson, questions } of content.lessons) {
    children.push(
      para(lesson.title + (lesson.pages ? ` | صفحه‌های ${lesson.pages}` : ''), 'Heading1', true),
    );
    questions.forEach((q, i) => {
      children.push(
        para(
          `سؤال ${fa(i + 1)}${q.source_page ? ` — صفحهٔ ${fa(q.source_page)}` : ''}`,
          'Heading2',
          true,
        ),
      );
      children.push(para(q.text, 'Normal', true));
      q.choices.forEach((c, j) =>
        children.push(
          para(`${labels[j]}) ${c}${j === q.correct_index ? ' (پاسخ صحیح)' : ''}`, 'Normal', true),
        ),
      );
      children.push(para(`پاسخ: ${answerText(q)}`, 'Answer', !!q.explanation));
      if (q.explanation) children.push(para(`توضیح پاسخ: ${q.explanation}`, 'Normal'));
    });
  }
  return Packer.toBlob(
    new Document({
      creator: 'دانوش',
      title: content.book.title,
      styles: {
        default: {
          document: {
            run: { font: 'Vazirmatn', size: 24, sizeComplexScript: 24 },
            paragraph: { alignment: AlignmentType.RIGHT },
          },
        },
        paragraphStyles: [
          {
            id: 'Title',
            name: 'عنوان کتاب',
            basedOn: 'Normal',
            next: 'Heading1',
            run: { bold: true, boldComplexScript: true, size: 40, sizeComplexScript: 40 },
            paragraph: { outlineLevel: 0 },
          },
          {
            id: 'Heading1',
            name: 'عنوان درس',
            basedOn: 'Normal',
            next: 'Normal',
            run: { bold: true, boldComplexScript: true, size: 32, sizeComplexScript: 32 },
            paragraph: { outlineLevel: 1 },
          },
          {
            id: 'Heading2',
            name: 'سؤال',
            basedOn: 'Normal',
            next: 'Normal',
            run: { bold: true, boldComplexScript: true },
            paragraph: { outlineLevel: 2 },
          },
          { id: 'Answer', name: 'پاسخ', basedOn: 'Normal', run: { color: '17665F' } },
        ],
      },
      sections: [
        {
          properties: {
            page: {
              size: { width: 11906, height: 16838 },
              margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 },
            },
          },
          children,
        },
      ],
    }),
  );
}
export async function validatePdf(file: File) {
  if (!file.size || file.size > 25 * 1024 * 1024)
    throw new Error('فایل PDF باید بین یک بایت و ۲۵ مگابایت باشد.');
  const start = await file.slice(0, 8).text(),
    end = await file.slice(-2048).text();
  if (!start.startsWith('%PDF-') || !end.includes('%%EOF'))
    throw new Error(
      'این فایل ساختار اولیهٔ PDF معتبر را ندارد. فایل ذخیره‌شده از چاپ مرورگر را انتخاب کنید.',
    );
}
