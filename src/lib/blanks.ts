// Tokens are plain text, never HTML. Slot answers are separately structured; old free-text blanks remain valid.
export const MAX_BLANKS = 20;
export const blankTokenPattern = /\[\[(\d+)\]\]/g;
export function blankMarkers(text: string): number[] {
  return [...text.matchAll(blankTokenPattern)].map((match) => Number(match[1]));
}
export function canonicalBlankAnswer(answers: string[]): string {
  return answers.map((answer, i) => `${i + 1}) ${answer}`).join('\n');
}
export function reindexBlanks(text: string, answers: string[]) {
  const markers = blankMarkers(text);
  // Do not silently reinterpret manually duplicated or unknown identifiers.
  if (
    new Set(markers).size !== markers.length ||
    markers.some((n) => !Number.isSafeInteger(n) || n < 1 || n > answers.length)
  )
    return { text, answers };
  let index = 0;
  return {
    text: text.replace(blankTokenPattern, () => `[[${++index}]]`),
    answers: markers.map((n) => answers[n - 1]),
  };
}
export function insertBlank(text: string, answers: string[], start: number, end: number) {
  if (answers.length >= MAX_BLANKS)
    throw new Error('در هر سؤال حداکثر ۲۰ جای‌خالی می‌توانی داشته باشی.');
  const markers = blankMarkers(text);
  if (markers.length !== answers.length || markers.some((n, i) => n !== i + 1))
    throw new Error('ابتدا شماره‌های جای‌خالی را اصلاح کن.');
  // Selection must not split an existing marker.
  const entries = [...text.matchAll(blankTokenPattern)];
  if (
    entries.some(
      (m) =>
        (start < m.index! + m[0].length && end > m.index!) ||
        (start === end && start > m.index! && start < m.index! + m[0].length),
    )
  )
    throw new Error('نشانگر را بیرون از جای‌خالی‌های قبلی بگذار.');
  const selected = text.slice(start, end);
  const before = text.slice(0, start),
    after = text.slice(end);
  const oldId = answers.length + 1;
  const result = reindexBlanks(before + `[[${oldId}]]` + after, [...answers, selected]);
  const newIndex = blankMarkers(before).length + 1;
  const caret = before.length + `[[${newIndex}]]`.length;
  return { ...result, caret };
}
export function removeBlank(text: string, answers: string[], index: number) {
  // Explicit removal restores the answer in the sentence instead of discarding the user's word.
  const restored = text.replace(`[[${index + 1}]]`, () => answers[index] || '');
  return reindexBlanks(restored, answers);
}
export function displayQuestionText(q: {
  text: string;
  kind: string;
  blank_answers?: string[];
}): string {
  return q.kind === 'blank' && q.blank_answers?.length
    ? q.text.replace(blankTokenPattern, (_m, n) => `………… (${Number(n).toLocaleString('fa-IR')})`)
    : q.text;
}
