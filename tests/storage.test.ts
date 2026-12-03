import { beforeEach, describe, it, expect, vi } from 'vitest';
const m = vi.hoisted(() => ({
  upload: vi.fn(),
  insert: vi.fn(),
  remove: vi.fn(),
  verify: vi.fn(),
  signed: vi.fn(),
  metadataDelete: vi.fn(),
  getUser: vi.fn(),
}));
vi.mock('../src/lib/supabase', () => ({
  supabase: {
    auth: { getUser: m.getUser },
    storage: { from: () => ({ upload: m.upload, remove: m.remove, createSignedUrl: m.signed }) },
    from: () => ({
      insert: m.insert,
      select: () => ({ eq: () => ({ maybeSingle: m.verify }) }),
      delete: () => ({ eq: m.metadataDelete }),
    }),
  },
}));
import { storeExport, downloadFile, removeFile } from '../src/lib/data';
import type { ExportFile } from '../src/lib/types';
const file: ExportFile = {
  id: 'f',
  user_id: 'owner',
  created_at: new Date().toISOString(),
  name: 'کتاب آزمایشی.pdf',
  format: 'pdf',
  book_title: 'آزمایش',
  lesson_title: null,
  storage_path: 'owner/f.pdf',
  size: 15,
};
beforeEach(() => {
  vi.resetAllMocks();
  m.getUser.mockResolvedValue({ data: { user: { id: 'owner' } } });
  m.upload.mockResolvedValue({ error: null });
  m.insert.mockResolvedValue({ error: null });
  m.remove.mockResolvedValue({ error: null });
  m.verify.mockResolvedValue({ data: null, error: null });
  m.metadataDelete.mockResolvedValue({ error: null });
});
describe('private export lifecycle', () => {
  it('uses owner UUID folders, non-overwriting upload, matching MIME and only then metadata', async () => {
    await storeExport(new Blob(['%PDF'], { type: 'application/pdf' }), 'pdf', 'کتاب', 'درس');
    expect(m.upload).toHaveBeenCalledOnce();
    const [path, blob, options] = m.upload.mock.calls[0];
    expect(path).toMatch(/^owner\/[\da-f-]{36}\.pdf$/);
    expect(blob.size).toBe(4);
    expect(options).toEqual({ contentType: 'application/pdf', upsert: false });
    expect(m.insert.mock.calls[0][0]).toMatchObject({
      storage_path: path,
      book_title: 'کتاب',
      lesson_title: 'درس',
      size: 4,
    });
    expect(m.upload.mock.invocationCallOrder[0]).toBeLessThan(m.insert.mock.invocationCallOrder[0]);
  });
  it('does not report success or insert metadata on an upload error', async () => {
    m.upload.mockResolvedValue({ error: new Error('upload failed') });
    await expect(storeExport(new Blob(['x']), 'docx', 'آزمون', null)).rejects.toThrow();
    expect(m.insert).not.toHaveBeenCalled();
  });
  it('cleans an orphan only after confirming metadata was not committed', async () => {
    m.insert.mockResolvedValue({ error: new Error('metadata failed') });
    await expect(storeExport(new Blob(['x']), 'docx', 'آزمون', null)).rejects.toThrow(
      'metadata failed',
    );
    expect(m.verify).toHaveBeenCalledOnce();
    expect(m.remove).toHaveBeenCalledOnce();
  });
  it('does not delete a successfully committed file after a lost response', async () => {
    m.insert.mockResolvedValue({ error: new Error('response lost') });
    m.verify.mockResolvedValue({ data: { id: 'committed' }, error: null });
    await expect(storeExport(new Blob(['x']), 'docx', 'آزمون', null)).resolves.toBeUndefined();
    expect(m.remove).not.toHaveBeenCalled();
  });
  it('leaves uncertain commits recoverable rather than deleting blindly', async () => {
    m.insert.mockResolvedValue({ error: new Error('network') });
    m.verify.mockResolvedValue({ data: null, error: new Error('offline') });
    await expect(storeExport(new Blob(['x']), 'pdf', 'آزمون', null)).rejects.toThrow('مشخص نیست');
    expect(m.remove).not.toHaveBeenCalled();
  });
  it('reports cleanup failure with an explicit recovery path', async () => {
    m.insert.mockResolvedValue({ error: new Error('metadata') });
    m.remove.mockResolvedValue({ error: new Error('offline') });
    await expect(storeExport(new Blob(['x']), 'pdf', 'آزمون', null)).rejects.toThrow(
      'بررسی فایل‌های ثبت‌نشده',
    );
  });
  it('does not remove metadata if deleting storage fails', async () => {
    m.remove.mockResolvedValue({ error: new Error('offline') });
    await expect(removeFile(file)).rejects.toThrow();
    expect(m.metadataDelete).not.toHaveBeenCalled();
  });
  it('explains retry if storage deleted but metadata deletion failed', async () => {
    m.metadataDelete.mockResolvedValue({ error: new Error('offline') });
    await expect(removeFile(file)).rejects.toThrow('دوباره');
  });
  it('requests only a 60-second signed URL and the display filename', async () => {
    m.signed.mockResolvedValue({ error: new Error('stop before DOM') });
    await expect(downloadFile(file)).rejects.toThrow();
    expect(m.signed).toHaveBeenCalledWith('owner/f.pdf', 60, { download: file.name });
  });
});
