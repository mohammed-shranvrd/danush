import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stagePages } from '../scripts/stage-pages.mjs';

async function fixture(run) {
  const root = await mkdtemp(join(tmpdir(), 'danush-pages-'));
  const source = join(root, 'dist'),
    target = join(root, 'docs');
  await mkdir(join(source, 'assets'), { recursive: true });
  await mkdir(target);
  await writeFile(join(source, 'index.html'), '<html lang="fa">test</html>');
  await writeFile(join(source, 'assets/one.js'), 'test');
  await writeFile(join(target, 'report.md'), 'Preserve this audit.');
  try {
    await run({ source, target });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
test('publishes executable HTML/assets while preserving audit documents', async () =>
  fixture(async ({ source, target }) => {
    await stagePages(source, target);
    assert.match(await readFile(join(target, 'index.html'), 'utf8'), /lang="fa"/);
    assert.equal(await readFile(join(target, 'report.md'), 'utf8'), 'Preserve this audit.');
    await access(join(target, '.nojekyll'));
  }));
test('rebuild removes only obsolete files from its own manifest', async () =>
  fixture(async ({ source, target }) => {
    await stagePages(source, target);
    await rm(join(source, 'assets/one.js'));
    await writeFile(join(source, 'assets/two.js'), 'new');
    await stagePages(source, target);
    await assert.rejects(access(join(target, 'assets/one.js')));
    await access(join(target, 'assets/two.js'));
    await access(join(target, 'report.md'));
  }));
test('never overwrites an unmanaged index document', async () =>
  fixture(async ({ source, target }) => {
    await writeFile(join(target, 'index.html'), 'original');
    await assert.rejects(stagePages(source, target), /unmanaged/);
    assert.equal(await readFile(join(target, 'index.html'), 'utf8'), 'original');
  }));
test('rejects a tampered managed-file manifest without deleting reports', async () =>
  fixture(async ({ source, target }) => {
    await writeFile(
      join(target, '.danush-build-manifest.json'),
      JSON.stringify({ files: ['report.md'] }),
    );
    await assert.rejects(stagePages(source, target), /Invalid/);
    await access(join(target, 'report.md'));
  }));
