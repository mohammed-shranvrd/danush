import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const userId = 'a2747cd4-e8a2-448b-90f0-1a55be0f0da1';
const now = new Date().toISOString();
const user = {
  id: userId,
  email: 'synthetic@example.com',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { display_name: 'همراه آزمایشی' },
  aud: 'authenticated',
  created_at: now,
};
const token = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 7200, role: 'authenticated' })).toString('base64url')}.test`;
const session = {
  access_token: token,
  refresh_token: 'test-only-fake-token',
  expires_at: Math.floor(Date.now() / 1000) + 7200,
  expires_in: 7200,
  token_type: 'bearer',
  user,
};
const owned = { user_id: userId, created_at: now, updated_at: now, position: 0 };
async function mock(page: Page, loggedIn = true) {
  const tables: Record<string, Record<string, unknown>[]> = {
    danush_books: [
      {
        ...owned,
        id: 'book-1',
        title: 'دفتر تمرین آزمایشی',
        subject: 'محتوای مصنوعی برای آزمون',
        grade: 'دوازدهم',
        academic_year: '۱۴۰۵–۱۴۰۶',
        publisher: '',
        edition: '',
      },
    ],
    danush_lessons: [
      { ...owned, id: 'lesson-1', book_id: 'book-1', title: 'درس آزمایشی اول', pages: '۱۲–۱۸' },
    ],
    danush_questions: [
      {
        ...owned,
        id: 'q-1',
        lesson_id: 'lesson-1',
        text: 'پرسش‌های درس اول: گزینهٔ صحیح را مشخص کنید. این نمونه، نیم‌فاصله و حروف پ، چ، ژ، گ، ک و ی را بررسی می‌کند.\nمتن چندخطی و English 123؛ عدد فارسی ۱۲۳.',
        kind: 'test',
        choices: ['پاسخ اول با حروف گ و ژ', 'گزینهٔ صحیح؛ سلام English 123', 'گزینهٔ سوم'],
        correct_index: 1,
        answer: '',
        explanation: 'این یک نمونهٔ ساختگی برای بررسی قلم و راست‌به‌چپ است.\nخط دوم پاسخ.',
        source_page: 12,
      },
    ],
    danush_exports: [],
  };
  let failNext = false;
  if (loggedIn)
    await page.addInitScript(
      ({ session }) => {
        localStorage.setItem('danush-auth', JSON.stringify(session));
      },
      { session },
    );
  await page.route('https://zxaxsunlfhgiwaysblhz.supabase.co/**', async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname.endsWith('/auth/v1/user')) return json(user);
    if (url.pathname.includes('/auth/v1/token')) return json(session);
    if (url.pathname.includes('/auth/v1/signup')) return json(session);
    if (url.pathname.includes('/auth/v1/logout')) return route.fulfill({ status: 204 });
    if (failNext && req.method() !== 'GET') {
      failNext = false;
      return route.abort('internetdisconnected');
    }
    if (url.pathname.includes('/rpc/')) {
      const payload = req.postDataJSON();
      if (url.pathname.endsWith('danush_reorder'))
        payload.ids.forEach((id: string, i: number) => {
          const row = tables[`danush_${payload.entity}`].find((r) => r.id === id);
          if (row) row.position = i;
        });
      return json(null);
    }
    if (url.pathname.includes('/storage/')) {
      if (req.method() === 'POST' && url.pathname.includes('/sign/'))
        return json({ signedURL: '/object/sign/synthetic?token=test' });
      if (req.method() === 'POST') return json({ Key: 'test' });
      if (req.method() === 'DELETE') return json([]);
      return json([]);
    }
    const name = url.pathname.split('/').pop()!,
      rows = tables[name];
    if (!rows) return json({ message: 'Unexpected request' }, 400);
    const id = url.searchParams.get('id')?.replace('eq.', '');
    if (req.method() === 'GET') return json(rows);
    if (req.method() === 'POST') {
      const row = {
        ...owned,
        ...req.postDataJSON(),
        id: req.postDataJSON().id || crypto.randomUUID(),
      };
      rows.push(row);
      return json(row);
    }
    if (req.method() === 'PATCH') {
      const row = rows.find((r) => r.id === id);
      Object.assign(row!, req.postDataJSON());
      return json(row);
    }
    if (req.method() === 'DELETE') {
      tables[name] = rows.filter((r) => r.id !== id);
      return json({ id });
    }
    return json(null);
  });
  return {
    tables,
    fail: () => {
      failNext = true;
    },
  };
}
test('auth UI, password notice, registration, session refresh and logout (mock API)', async ({
  page,
}) => {
  await mock(page, false);
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'ادامهٔ مسیر یادگیری' })).toBeVisible();
  await expect(page.getByText(/بازیابی رمز در این نسخه فعال نیست/)).toBeVisible();
  await page.getByRole('button', { name: 'ساخت حساب', exact: true }).click();
  await page.getByLabel('نام نمایشی').fill('آزمایشی');
  await page.getByLabel('ایمیل', { exact: true }).fill('synthetic@example.com');
  await page.getByLabel('رمز عبور', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'ساخت حساب و شروع' }).click();
  await expect(page.getByRole('heading', { name: 'کتابخانهٔ من.' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'کتابخانهٔ من.' })).toBeVisible();
  await page.getByRole('button', { name: 'خروج از حساب' }).click();
  await expect(page.getByRole('heading', { name: 'ادامهٔ مسیر یادگیری' })).toBeVisible();
});
test('book, lesson and question forms, reorder, safe text and failed network retain content (mock API)', async ({
  page,
}) => {
  const api = await mock(page);
  await page.goto('');
  await page.getByRole('button', { name: 'افزودن کتاب جدید' }).click();
  await page.getByLabel('نام کتاب', { exact: true }).fill('کتاب دوم مصنوعی');
  await page.getByRole('button', { name: 'ذخیره', exact: true }).click();
  await expect(page.getByRole('link', { name: 'کتاب دوم مصنوعی', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'دفتر تمرین آزمایشی', exact: true }).click();
  await page.getByRole('button', { name: 'افزودن درس', exact: true }).click();
  await page.getByLabel('عنوان درس').fill('درس دوم');
  await page.getByRole('button', { name: 'ذخیره', exact: true }).click();
  await expect(page.getByRole('link', { name: 'درس دوم', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'درس آزمایشی اول', exact: true }).click();
  await page.getByRole('button', { name: 'افزودن سؤال', exact: true }).click();
  await page.getByLabel('متن سؤال').fill('<img src=x onerror=alert(1)> متن آزمایشی');
  await page.getByLabel('پاسخ', { exact: true }).fill('پاسخ\nچندخطی');
  // The pre-save fetch also runs; fail the subsequent mutation, not the fetch.
  api.fail();
  await page.getByRole('button', { name: 'ذخیره و سؤال بعدی' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('متن سؤال')).toHaveValue('<img src=x onerror=alert(1)> متن آزمایشی');
  await page.getByRole('button', { name: 'ذخیره و سؤال بعدی' }).click();
  await expect(page.getByLabel('متن سؤال')).toHaveValue('');
  await page.getByLabel('متن سؤال').fill('جای‌خالی ___');
  await page.getByRole('dialog').getByRole('combobox').selectOption('blank');
  await page.getByLabel('پاسخ (پاسخ یک یا چند جای‌خالی)').fill('یک پاسخ');
  await page.getByRole('button', { name: 'ذخیرهٔ سؤال', exact: true }).click();
  await expect(page.locator('.question-card')).toHaveCount(3);
  await expect(page.locator('.question-card img')).toHaveCount(0);
  await page
    .locator('.question-card')
    .last()
    .getByRole('button', { name: 'انتقال به بالا' })
    .click();
  await expect
    .poll(() => api.tables.danush_questions.find((q) => q.text === 'جای‌خالی ___')?.position)
    .toBe(1);
});
test('DOCX upload, print preview PDF and PDF manual upload, backup validation (mock API)', async ({
  page,
}) => {
  const api = await mock(page);
  await page.goto('#/preview/book/book-1');
  await expect(page.getByRole('heading', { name: 'پیش‌نمایش و خروجی' })).toBeVisible();
  await page.getByRole('button', { name: 'ساخت و ذخیرهٔ Word' }).click();
  await expect(page.getByText(/فایل Word ساخته و در فضای خصوصی/)).toBeVisible();
  expect(api.tables.danush_exports).toHaveLength(1);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  mkdirSync('artifacts', { recursive: true });
  await page.pdf({
    path: 'artifacts/browser-persian.pdf',
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
  });
  await page.emulateMedia({ media: 'screen' });
  await page.locator('input[type=file]').setInputFiles('artifacts/browser-persian.pdf');
  await expect(page.getByText(/PDF انتخاب‌شده در فضای خصوصی/)).toBeVisible();
  expect(api.tables.danush_exports).toHaveLength(2);
  await page.goto('#/backup');
  await expect(page.getByRole('heading', { name: 'پشتیبان‌گیری و بازیابی' })).toBeVisible();
  const before = api.tables.danush_books.length;
  await page.locator('input[type=file]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":2,"books":[]}'),
  });
  await expect(page.getByRole('alert')).toContainText('معتبر نیست');
  expect(api.tables.danush_books.length).toBe(before);
  await expect(page.getByRole('button', { name: 'تأیید و افزودن اطلاعات' })).toHaveCount(0);
});
test('360px, tablet, desktop, hash deep-link refresh and local font loading (mock API)', async ({
  page,
}) => {
  await mock(page);
  mkdirSync('artifacts', { recursive: true });
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('');
    await expect(page.getByRole('heading', { name: 'کتابخانهٔ من.' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `artifacts/library-${width}.png`, fullPage: true });
    await page.goto('#/lesson/lesson-1');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'درس آزمایشی اول', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `artifacts/lesson-${width}.png`, fullPage: true });
  }
  await page.goto('#/fonts');
  await expect(
    page.getByRole('heading', { name: 'فونت و راهنمای نصب', exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.fonts.check('700 16px Vazirmatn'))).toBe(true);
});
test('auth layout at 360px and desktop', async ({ page }) => {
  await mock(page, false);
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('');
    await expect(page.getByRole('heading', { name: 'ادامهٔ مسیر یادگیری' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `artifacts/auth-${width}.png`, fullPage: true });
  }
});
test('edit/delete and accessible option controls with one correct answer (mock API)', async ({
  page,
}) => {
  const api = await mock(page);
  page.on('dialog', (d) => d.accept());
  await page.goto('');
  await page.locator('.book-card').getByRole('button', { name: 'ویرایش', exact: true }).click();
  await page.getByLabel('نام کتاب', { exact: true }).fill('نام ویرایش‌شده');
  await page.getByRole('button', { name: 'ذخیره', exact: true }).click();
  await page.getByRole('link', { name: 'نام ویرایش‌شده', exact: true }).click();
  await page.locator('.lesson-row').getByRole('button', { name: 'ویرایش', exact: true }).click();
  await page.getByLabel('عنوان درس').fill('درس ویرایش‌شده');
  await page.getByRole('button', { name: 'ذخیره', exact: true }).click();
  await page.getByRole('link', { name: 'درس ویرایش‌شده', exact: true }).click();
  await page.getByRole('button', { name: 'افزودن سؤال', exact: true }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('combobox').selectOption('test');
  await page.getByLabel('متن سؤال').fill('آزمون گزینه‌های مصنوعی');
  await page.getByLabel('متن گزینهٔ الف', { exact: true }).fill('گزینه یک');
  await page.getByLabel('متن گزینهٔ ب', { exact: true }).fill('گزینه دو');
  await expect(page.getByRole('button', { name: 'حذف گزینهٔ الف', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'ذخیرهٔ سؤال', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText('یک گزینه');
  expect(api.tables.danush_questions).toHaveLength(1);
  await page.getByRole('button', { name: 'افزودن گزینه', exact: true }).click();
  await page.getByLabel('متن گزینهٔ ج', { exact: true }).fill('گزینه سه');
  await page.getByLabel('گزینهٔ صحیح ج', { exact: true }).check();
  await page.getByRole('button', { name: 'گزینهٔ ج به بالا', exact: true }).click();
  await expect(page.getByLabel('گزینهٔ صحیح ب', { exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'ذخیرهٔ سؤال', exact: true }).click();
  await expect(page.locator('.question-card')).toHaveCount(2);
  const last = page.locator('.question-card').last();
  await expect(last.locator('.answer-block')).toContainText('گزینه سه');
  await last.getByRole('button', { name: 'حذف', exact: true }).click();
  await expect(page.locator('.question-card')).toHaveCount(1);
  await page.getByRole('link', { name: 'نام ویرایش‌شده', exact: true }).click();
  await page.locator('.lesson-row').getByRole('button', { name: 'حذف', exact: true }).click();
  await expect(page.locator('.lesson-row')).toHaveCount(0);
  await page.getByRole('link', { name: 'کتابخانهٔ من', exact: true }).click();
  await page.locator('.book-card').getByRole('button', { name: 'حذف', exact: true }).click();
  await expect(page.locator('.book-card')).toHaveCount(0);
});
test('mobile question form and a multi-page, multiline Persian print document (mock API)', async ({
  page,
}) => {
  const api = await mock(page);
  page.on('dialog', (d) => d.accept());
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('#/lesson/lesson-1');
  await page.getByRole('button', { name: 'افزودن سؤال', exact: true }).click();
  await page.getByRole('dialog').getByRole('combobox').selectOption('test');
  await expect(page.getByLabel('متن گزینهٔ الف', { exact: true })).toBeVisible();
  expect(
    await page.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
  await page.screenshot({ path: 'artifacts/question-form-360.png', fullPage: true });
  await page.getByRole('dialog').getByRole('button', { name: 'بستن', exact: true }).first().click();
  const sample = api.tables.danush_questions[0];
  for (let i = 1; i <= 12; i++)
    api.tables.danush_questions.push({
      ...sample,
      id: `long-${i}`,
      position: i,
      kind: i % 2 ? 'written' : 'blank',
      choices: [],
      correct_index: null,
      text:
        `پرسش مصنوعی شماره ${i}\n` +
        'این سطر برای آزمون صفحه‌بندی، نیم‌فاصله و خوانایی متن فارسی است. English 123\n'.repeat(3),
      answer: 'پاسخ چندخطی با حروف پ، چ، ژ، گ، ک و ی.\nخط دوم پاسخ؛ عدد ۱۲۳.',
      explanation: 'این دادهٔ واقعی کتاب یا دانش‌آموز نیست.',
    });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('#/preview/book/book-1');
  await page.reload();
  await expect(page.locator('.paper-wrap .paper-question')).toHaveCount(13);
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ media: 'print' });
  await page.pdf({
    path: 'artifacts/pagination-persian.pdf',
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
  });
});
