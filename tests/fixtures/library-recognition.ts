import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

// One fixed, image-only PDF generated with workers/files/test_recognition.py scan().
export const scannedPage = {
  name: 'Scanned.pdf',
  mimeType: 'application/pdf',
  buffer: inflateSync(
    Buffer.from(
      JSON.parse(readFileSync(new URL('./synthetic-scan.json', import.meta.url), 'utf8')) as string,
      'base64',
    ),
  ),
};
