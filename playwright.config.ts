import { randomUUID } from 'node:crypto';
import { defineConfig } from '@playwright/test';
const testSocket =
  process.env.LIBRARY_REAL_SCAN === '1' ? '' : '/tmp/competencyprep-qa-' + randomUUID() + '.sock';
const realImageSocket = !testSocket && process.env.LIBRARY_IMAGE_SOCKET;
const imageSocket = realImageSocket || '/tmp/competencyprep-img-' + randomUUID() + '/inspect.sock';
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  use: { baseURL: 'http://127.0.0.1:5183', browserName: 'chromium', trace: 'retain-on-failure' },
  webServer: [
    {
      command: 'node --import tsx tests/fixtures/ai-provider.ts',
      url: 'http://127.0.0.1:8181/health',
      env: {
        APP_ENV: 'test',
        LIBRARY_TEST_SOCKET: testSocket,
        LIBRARY_TEST_IMAGE_SOCKET: realImageSocket ? '' : imageSocket,
      },
      reuseExistingServer: false,
    },
    {
      command: 'npm run start:api',
      env: {
        PORT: '3101',
        LIBRARY_OCR_ENABLED: 'true',
        LIBRARY_TRANSCRIPTION_ENABLED: 'true',
        LIBRARY_AUDIO_FORMATS: 'wav,mp3,m4a',
        LIBRARY_VIDEO_FORMATS: 'mp4,webm',
        LIBRARY_VIDEO_SOCKET: imageSocket,
        LIBRARY_MAX_VIDEO_BYTES: '2097152',
        LIBRARY_AUDIO_SOCKET: imageSocket,
        LIBRARY_DOCUMENT_FORMATS: 'pdf,docx,pptx,xlsx',
        LIBRARY_DOCUMENT_SOCKET: imageSocket,
        LIBRARY_IMAGE_FORMATS: 'png,jpeg,webp',
        LIBRARY_MAX_IMAGE_BYTES: '262144',
        LIBRARY_IMAGE_SOCKET: imageSocket,
        LIBRARY_TEST_SOCKET: testSocket,
        APP_ENV: 'test',
        FIREBASE_PROJECT_ID: 'demo-competencyprep',
        AI_CREDENTIAL_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
        WEB_ORIGIN: 'http://127.0.0.1:5183',
        AI_CUSTOM_PROVIDERS: JSON.stringify([
          {
            id: 'qa-provider',
            label: 'Local test provider',
            protocol: 'openai-chat',
            baseUrl: 'http://127.0.0.1:8181/v1',
          },
        ]),
      },
      url: 'http://127.0.0.1:3101/api/v1/health',
      reuseExistingServer: false,
      timeout: 30000,
    },
    {
      command: 'npm run dev -w @competencyprep/web -- --port 5183 --bypass-lock',
      env: {
        API_PROXY_TARGET: 'http://127.0.0.1:3101',
        VITE_USE_EMULATORS: 'true',
        VITE_AUTH_EMULATOR_PORT: new URL(
          `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'}`,
        ).port,
      },
      url: 'http://127.0.0.1:5183',
      reuseExistingServer: false,
      timeout: 30000,
    },
  ],
});
