import { blankMarkers, canonicalBlankAnswer, MAX_BLANKS } from './blanks';
import { z } from 'zod';
import type { Library, QuestionInput } from './types';
import { ordered } from './types';
const required = z
  .string()
  .max(20000)
  .refine((v) => v.trim().length > 0, 'این فیلد نباید خالی باشد.');
export const titleSchema = z
  .string()
  .max(300)
  .refine((v) => !!v.trim(), 'عنوان را وارد کنید.');
export const questionSchema = z
  .object({
    text: required,
    kind: z.enum(['test', 'written', 'blank']),
    answer: z.string().max(20000),
    choices: z.array(z.string().max(20000)).max(6),
    blank_answers: z.array(required).max(MAX_BLANKS).optional(),
    correct_index: z.number().int().nullable(),
    explanation: z.string().max(20000),
    source_page: z.number().int().positive().max(2147483647).nullable(),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.blank_answers?.length) {
      const markers = blankMarkers(q.text);
      if (
        q.kind !== 'blank' ||
        markers.length !== q.blank_answers.length ||
        markers.some((n, i) => n !== i + 1) ||
        [...q.text.matchAll(/\[\[(\d+)\]\]/g)].some((m, i) => m[1] !== String(i + 1))
      )
        ctx.addIssue({
          code: 'custom',
          message: 'تعداد و شمارهٔ جای‌خالی‌ها باید با پاسخ‌ها یکی باشد.',
          path: ['blank_answers'],
        });
      if (q.answer !== canonicalBlankAnswer(q.blank_answers))
        ctx.addIssue({
          code: 'custom',
          message: 'پاسخ‌های جای‌خالی با متن پاسخ هماهنگ نیستند.',
          path: ['answer'],
        });
    }
    if (q.kind === 'test') {
      if (q.choices.length < 2 || q.choices.some((c) => !c.trim()))
        ctx.addIssue({
          code: 'custom',
          message: '۲ تا ۶ گزینه با متن کامل لازم است.',
          path: ['choices'],
        });
      if (q.correct_index === null || q.correct_index < 0 || q.correct_index >= q.choices.length)
        ctx.addIssue({
          code: 'custom',
          message: 'دقیقاً یک گزینهٔ صحیح انتخاب کنید.',
          path: ['correct_index'],
        });
    } else {
      if (!q.answer.trim())
        ctx.addIssue({ code: 'custom', message: 'پاسخ سؤال الزامی است.', path: ['answer'] });
      if (q.choices.length || q.correct_index !== null)
        ctx.addIssue({ code: 'custom', message: 'این نوع سؤال گزینه ندارد.' });
    }
  });
// Extend by composition so strict question payload does not reject backup-only dates.
const backupQuestion = z
  .object({
    ...questionSchema.shape,
    created_at: z.iso.datetime({ offset: true }),
    updated_at: z.iso.datetime({ offset: true }),
  })
  .strict()
  .superRefine((q, ctx) => {
    const { created_at, updated_at, ...input } = q;
    void created_at;
    void updated_at;
    const r = questionSchema.safeParse(input);
    if (!r.success)
      for (const i of r.error.issues)
        ctx.addIssue({ code: 'custom', message: i.message, path: i.path });
  });
export const backupSchema = z
  .object({
    version: z.union([z.literal(1), z.literal(2)]),
    exported_at: z.iso.datetime({ offset: true }),
    books: z
      .array(
        z
          .object({
            title: titleSchema,
            subject: z.string().max(1000),
            grade: z.string().max(1000),
            academic_year: z.string().max(1000),
            publisher: z.string().max(1000),
            edition: z.string().max(1000),
            teacher_name: z.string().max(1000).optional().default(''),
            lessons: z
              .array(
                z
                  .object({
                    title: titleSchema,
                    pages: z.string().max(1000),
                    questions: z.array(backupQuestion).max(10000),
                  })
                  .strict(),
              )
              .max(1000),
          })
          .strict(),
      )
      .max(1000),
  })
  .strict();
export type Backup = z.infer<typeof backupSchema>;
export function makeBackup(data: Library): Backup {
  return {
    version: 2,
    exported_at: new Date().toISOString(),
    books: ordered(data.books).map((b) => ({
      title: b.title,
      subject: b.subject,
      grade: b.grade,
      academic_year: b.academic_year,
      publisher: b.publisher,
      edition: b.edition,
      teacher_name: b.teacher_name || '',
      lessons: ordered(data.lessons.filter((l) => l.book_id === b.id)).map((l) => ({
        title: l.title,
        pages: l.pages,
        questions: ordered(data.questions.filter((q) => q.lesson_id === l.id)).map((q) => ({
          text: q.text,
          kind: q.kind,
          answer: q.answer,
          choices: q.choices,
          blank_answers: q.blank_answers || [],
          correct_index: q.correct_index,
          explanation: q.explanation,
          source_page: q.source_page,
          created_at: q.created_at,
          updated_at: q.updated_at,
        })),
      })),
    })),
  };
}
export function validateQuestion(q: QuestionInput) {
  const r = questionSchema.safeParse(q);
  if (!r.success) throw new Error(r.error.issues.map((i) => i.message).join(' '));
  return r.data;
}
