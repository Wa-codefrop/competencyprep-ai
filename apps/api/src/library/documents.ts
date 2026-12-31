import { z } from 'zod';
import { libraryTypes, type DocumentMime, type DocumentPreview } from '@competencyprep/contracts';
import { ApiError } from '../domain.js';
import { digest } from './inspection.js';
import { fileWorker } from './worker.js';

const profiles: Record<DocumentMime, { code: number; label: string; max: number }> = {
  [libraryTypes.pdf]: { code: 4, label: 'Page', max: 30 },
  [libraryTypes.docx]: { code: 5, label: 'Paragraph', max: 1000 },
  [libraryTypes.pptx]: { code: 6, label: 'Slide', max: 30 },
  [libraryTypes.xlsx]: { code: 7, label: 'Sheet 1', max: 1000 },
};
const unavailable = () =>
  new ApiError(503, 'EXTRACTION_UNAVAILABLE', 'Document extraction is unavailable. Retry later.');
const invalid = () =>
  new ApiError(
    422,
    'UNSUPPORTED_DOCUMENT',
    'Unable to read this document. Use a supported text document without active content, attachments or password protection.',
  );
const unit = z
  .object({
    text: z
      .string()
      .refine(
        (s) =>
          Buffer.byteLength(s) <= 8192 &&
          !/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(s.replace(/[\n\t]/g, '')),
      ),
    cell: z
      .string()
      .regex(/^[A-Z](?:[1-9][0-9]{0,2}|1000)$/)
      .optional(),
  })
  .strict();

export function checkDocumentHeader(mime: DocumentMime, bytes: Buffer) {
  const magic = mime === libraryTypes.pdf ? Buffer.from('%PDF-') : Buffer.from([80, 75, 3, 4]);
  if (!bytes.subarray(0, magic.length).equals(magic)) throw invalid();
}
export function documentExtractor(path: string, ocr = false) {
  return async (mime: DocumentMime, bytes: Buffer): Promise<DocumentPreview> => {
    checkDocumentHeader(mime, bytes);
    const profile = profiles[mime];
    if (ocr && mime !== libraryTypes.pdf) throw unavailable();
    const response = await fileWorker(path, ocr ? 14 : profile.code, bytes, 65536, unavailable);
    if (ocr && response.equals(Buffer.from('REJECT')))
      throw new ApiError(
        422,
        'NO_TEXT',
        'No readable text. Try a clearer English scan with up to three scanned pages.',
      );
    if (response.equals(Buffer.from('REJECT'))) throw invalid();
    if (!response.subarray(0, 5).equals(Buffer.from('TEXT\0'))) throw unavailable();
    try {
      const raw = new TextDecoder('utf-8', { fatal: true }).decode(response.subarray(5));
      const units = z.array(unit).min(1).max(profile.max).parse(JSON.parse(raw));
      const lines: DocumentPreview['lines'] = [];
      let previous = 0;
      for (const [index, { cell, text }] of units.entries()) {
        if (mime === libraryTypes.xlsx) {
          if (!cell || text.includes('\n')) throw unavailable();
          const order = Number(cell.slice(1)) * 26 + cell.charCodeAt(0);
          if (order <= previous) throw unavailable();
          previous = order;
        } else if (cell) throw unavailable();
        const source = profile.label + ' ' + (cell ? '· ' + cell : index + 1);
        for (const line of text.split('\n')) {
          if (lines.length >= 2048) throw unavailable();
          lines.push({ source, text: line });
        }
      }
      if (!lines.some((line) => line.text.trim())) throw unavailable();
      return { lines, previewDigest: digest(JSON.stringify(lines)) };
    } catch {
      throw unavailable();
    }
  };
}
