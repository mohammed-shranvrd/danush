import { readdir, readFile, writeFile, mkdir, copyFile, unlink } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const manifestName = '.danush-build-manifest.json';
const allowed = (name) =>
  /^(index\.html|\.nojekyll|(?:assets|fonts)\/[A-Za-z0-9_.\-/]+)$/.test(name) &&
  !name.split('/').includes('..');
async function readOptional(path) {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}
async function walk(root, prefix = '') {
  const files = [];
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.isDirectory()) files.push(...(await walk(root, name + '/')));
    else if (entry.isFile()) files.push(name);
    else throw new Error('Unexpected build entry: ' + name);
  }
  return files.sort();
}
// Only files recorded by this publisher can be replaced or removed. Audit documents are preserved.
export async function stagePages(source = 'dist', target = 'docs') {
  const files = [...(await walk(source)), '.nojekyll'].sort();
  if (!files.includes('index.html') || files.some((name) => !allowed(name)))
    throw new Error('Unexpected build layout');
  const previousText = await readOptional(join(target, manifestName));
  const previous = previousText ? JSON.parse(previousText).files : [];
  if (
    !Array.isArray(previous) ||
    previous.some((name) => typeof name !== 'string' || !allowed(name))
  )
    throw new Error('Invalid managed-file manifest');
  for (const name of files) {
    if (!previous.includes(name) && (await readOptional(join(target, name))) !== null)
      throw new Error('Refusing to overwrite an unmanaged document: ' + name);
  }
  for (const name of files) {
    await mkdir(dirname(join(target, name)), { recursive: true });
    if (name === '.nojekyll') await writeFile(join(target, name), '');
    else await copyFile(join(source, name), join(target, name));
  }
  for (const name of previous.filter((name) => !files.includes(name))) {
    try {
      await unlink(join(target, name));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  await writeFile(join(target, manifestName), JSON.stringify({ files }, null, 2) + '\n');
  return files;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = await stagePages();
  console.log(
    `Staged ${files.length} application files in docs/; existing audit documents preserved.`,
  );
}
