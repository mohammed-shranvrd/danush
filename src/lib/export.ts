import { displayQuestionText } from './blanks';
import { fontWeights } from './fonts';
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
      blank_answers: q.blank_answers,
      correct_index: q.correct_index,
      source_page: q.source_page,
      explanation: q.explanation,
    }),
  );
  return { book, lessons: groups };
}
export async function waitForFonts() {
  const faces = await Promise.all(
    fontWeights.map(({ weight }) => document.fonts.load(`${weight} 16px Lahzeh`)),
  );
  await document.fonts.ready;
  if (
    faces.some((list) => !list.length || list.some((face) => face.status !== 'loaded')) ||
    fontWeights.some(({ weight }) => !document.fonts.check(`${weight} 16px Lahzeh`))
  )
    throw new Error('فونت بارگذاری نشد. اتصال و فایل‌های فونت را بررسی کنید.');
}
export async function makeDocx(content: ExportContent): Promise<Blob> {
  const { AlignmentType, Document, Packer, Paragraph, TextRun } = await import('docx');
  const familyForStyle = (style: string) =>
    style === 'Title'
      ? 'Lahzeh Black'
      : style === 'Heading1'
        ? 'Lahzeh Bold'
        : style === 'Heading2'
          ? 'Lahzeh SemiBold'
          : 'Lahzeh';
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
              ascii: familyForStyle(style),
              hAnsi: familyForStyle(style),
              cs: familyForStyle(style),
              eastAsia: familyForStyle(style),
            },
          }),
      ),
    });
  const children: DocxParagraph[] = [para(content.book.title, 'Title', true)];
  const meta = [
    content.book.subject,
    content.book.grade,
    content.book.academic_year,
    content.book.teacher_name && `دبیر: ${content.book.teacher_name}`,
  ]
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
      children.push(para(displayQuestionText(q), 'Normal', true));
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
            run: { font: 'Lahzeh', size: 24, sizeComplexScript: 24 },
            paragraph: { alignment: AlignmentType.RIGHT },
          },
        },
        paragraphStyles: [
          ...fontWeights.map((f) => ({
            id: `Lahzeh${f.name}`,
            name: `Lahzeh ${f.name} (${f.weight})`,
            basedOn: 'Normal',
            run: {
              font: { ascii: f.family, hAnsi: f.family, cs: f.family, eastAsia: f.family },
              bold: false,
              boldComplexScript: false,
            },
          })),
          {
            id: 'Title',
            name: 'عنوان کتاب',
            basedOn: 'Normal',
            next: 'Heading1',
            run: { bold: false, boldComplexScript: false, size: 40, sizeComplexScript: 40 },
            paragraph: { outlineLevel: 0 },
          },
          {
            id: 'Heading1',
            name: 'عنوان درس',
            basedOn: 'Normal',
            next: 'Normal',
            run: { bold: false, boldComplexScript: false, size: 32, sizeComplexScript: 32 },
            paragraph: { outlineLevel: 1 },
          },
          {
            id: 'Heading2',
            name: 'سؤال',
            basedOn: 'Normal',
            next: 'Normal',
            run: { bold: false, boldComplexScript: false },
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
