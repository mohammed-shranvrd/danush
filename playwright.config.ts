import { defineConfig } from '@playwright/test';
import chromium from '@sparticuz/chromium';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const libs = join(tmpdir(), 'danush-chromium-libs');
if (process.platform === 'linux' && !existsSync(join(libs, 'lib/libnspr4.so'))) {
  mkdirSync(libs, { recursive: true });
  const tar = join(libs, 'libs.tar');
  writeFileSync(
    tar,
    brotliDecompressSync(
      readFileSync(join(dirname(require.resolve('@sparticuz/chromium')), '../bin/al2023.tar.br')),
    ),
  );
  execFileSync('tar', ['xf', tar, '-C', libs]);
}
export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  use: {
    baseURL: process.env.TEST_BASE_URL || 'http://127.0.0.1:5173/danush/',
    launchOptions: {
      executablePath: await chromium.executablePath(),
      args: chromium.args.filter(
        (a) => a !== '--disable-web-security' && a !== '--allow-running-insecure-content',
      ),
      env: { ...process.env, LD_LIBRARY_PATH: `${libs}/lib:${process.env.LD_LIBRARY_PATH || ''}` },
    },
    headless: true,
  },
  reporter: 'list',
});
