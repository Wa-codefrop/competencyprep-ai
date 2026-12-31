import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { libraryTypes } from '@competencyprep/contracts';

// Only the fixed generator is invoked. This helper accepts no files or commands.
const samples = JSON.parse(
  execFileSync(
    'python3',
    ['-I', '-B', fileURLToPath(new URL('../../workers/files/samples.py', import.meta.url))],
    { encoding: 'utf8' },
  ),
) as Record<string, string>;
const documents = [
  {
    format: 'pdf',
    code: 4,
    units: [{ text: 'Private page' }, { text: 'First-in first-out. <b>Plain text</b>' }],
    anchor: 'Page 2',
  },
  {
    format: 'docx',
    code: 5,
    units: [{ text: 'Lesson' }, { text: '' }, { text: 'Δ and اردو' }],
    anchor: 'Paragraph 3',
  },
  {
    format: 'pptx',
    code: 6,
    units: [{ text: 'First' }, { text: '' }, { text: 'Third' }],
    anchor: 'Slide 3',
  },
  {
    format: 'xlsx',
    code: 7,
    units: [
      { text: 'Queues', cell: 'A1' },
      { text: '42', cell: 'C7' },
    ],
    anchor: 'Sheet 1 · C7',
  },
] as const;
export const documentSamples = documents.map((doc) => ({
  ...doc,
  name: 'Notes.' + doc.format,
  mimeType: libraryTypes[doc.format],
  buffer: Buffer.from(samples[doc.format]!, 'base64'),
}));
