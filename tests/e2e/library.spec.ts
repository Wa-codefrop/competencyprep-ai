import { execFileSync } from 'node:child_process';
import { scannedPage } from '../fixtures/library-recognition.js';
import { mediaSamples } from '../fixtures/library-media.js';
import { audioSamples } from '../fixtures/library-audio.js';
import { documentSamples } from '../fixtures/library-documents.js';
import { imageSamples, largePng } from '../fixtures/library-images.js';
import type { Page, APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { authEmulatorUrl } from '../fixtures/emulators.js';
import { mkdir, readFile } from 'node:fs/promises';

async function verifiedLearner(page: Page, request: APIRequestContext) {
  const email = 'library-' + randomUUID() + '@example.test';
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Library Learner');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!2026');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Library Learner.' })).toBeVisible();
  const codes = (
    await (
      await request.get(authEmulatorUrl + '/emulator/v1/projects/demo-competencyprep/oobCodes')
    ).json()
  ).oobCodes as { email: string; oobCode: string }[];
  await page.goto(
    '/auth/action?mode=verifyEmail&oobCode=' +
      encodeURIComponent(codes.find((c) => c.email === email)!.oobCode),
  );
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function connectStudyFixture(page: Page) {
  await page.getByRole('link', { name: 'AI connections', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'AI provider', exact: true })
    .selectOption('qa-provider');
  await page
    .getByRole('textbox', { name: 'Model name', exact: true })
    .fill('synthetic/library-model');
  await page.getByLabel('API key', { exact: true }).fill('synthetic-browser-provider-credential');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Save connection', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('has been saved');
}

test('private library organizes folders and safely handles a text upload and deletion', async ({
  page,
  request,
}) => {
  let keyCollision = false;
  page.on('console', (entry) => {
    if (entry.type() === 'error' && entry.text().includes('children with the same key'))
      keyCollision = true;
  });
  await verifiedLearner(page, request);
  await connectStudyFixture(page);
  await page.getByRole('link', { name: 'Digital library', exact: true }).click();
  await page.getByText('Manage folders (0)').click();
  await page.getByLabel('Folder name').fill('Data structures');
  await page.getByRole('button', { name: 'Create folder' }).click();
  await expect(page.getByText('Folder saved.')).toBeVisible();
  await page.getByLabel('View and upload folder').selectOption({ label: 'Data structures' });
  const text = 'Queue example\nFirst-in first-out. <b>Plain text</b>';
  await page.getByLabel('Add files to your library').setInputFiles([
    { name: 'Queues.txt', mimeType: 'text/plain', buffer: Buffer.from(text) },
    {
      name: 'Examples.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Topic,Example\r\nQueues,"FIFO, first out"\r\n'),
    },
  ]);
  const csv = page.getByRole('article').filter({ hasText: 'Examples.csv' });
  await csv.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(csv.getByRole('cell', { name: 'FIFO, first out' })).toBeVisible();
  await expect(csv.getByRole('table')).toHaveAccessibleName('2 rows · 2 columns');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(csv.getByRole('region', { name: 'CSV table preview' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.setViewportSize({ width: 1280, height: 800 });
  const getCsv = page.waitForEvent('download');
  await csv.getByRole('button', { name: 'Download', exact: true }).click();
  const saved = await getCsv;
  expect(saved.suggestedFilename()).toBe('Examples.csv');
  expect(await readFile(await saved.path(), 'utf8')).toBe(
    'Topic,Example\r\nQueues,"FIFO, first out"\r\n',
  );
  await csv.getByRole('button', { name: 'Remove file' }).click();
  await csv.getByRole('button', { name: 'Confirm removal' }).click();
  await expect(csv).toHaveCount(0);
  const article = page.getByRole('article').filter({ hasText: 'Queues.txt' });
  await expect(article).toBeVisible();
  await expect(article).toContainText('Data structures');
  await article.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(article.getByRole('region', { name: 'Private text preview' })).toHaveText(text);
  await expect(article.locator('b')).toHaveCount(0);
  await article.getByText('Study selected lines with AI').click();
  const send = article.getByRole('button', { name: 'Request document assistance' });
  await expect(send).toBeDisabled();
  const consent = article.getByRole('checkbox', { name: /I agree to send/ });
  await consent.check();
  await article.getByLabel('First line').fill('2');
  await expect(consent).not.toBeChecked();
  await expect(article.getByRole('region', { name: 'Selected passage for AI' })).not.toContainText(
    'Queue example',
  );
  await consent.check();
  await send.click();
  const results = article.getByRole('region', { name: 'Document study results' });
  await expect(results).toContainText('Queues.txt · Line 2');
  await expect(results).toContainText('First-in first-out.');
  await expect(consent).not.toBeChecked();
  await results.getByRole('button', { name: 'Clear results' }).click();
  await expect(results).toHaveCount(0);
  await article.getByRole('button', { name: 'Edit details' }).click();
  await article.getByLabel('Bookmark file').check();
  await article.getByLabel('Subject').fill('Algorithms');
  await article.getByRole('button', { name: 'Save file details' }).click();
  await expect(article).toContainText('Bookmarked');
  await page.reload();
  await page.getByLabel('Search my files').fill('Algorithms');
  await page.getByLabel('Bookmarks only').check();
  await expect(article).toBeVisible();
  const download = page.waitForEvent('download');
  await article.getByRole('button', { name: 'Download', exact: true }).click();
  expect(await readFile(await (await download).path(), 'utf8')).toBe(text);
  await page.setViewportSize({ width: 390, height: 844 });
  // Measure the first style update in both directions, before the later axe audit.
  const changes = await article
    .getByRole('button', { name: 'Preview', exact: true })
    .evaluate((button) => {
      const root = document.documentElement;
      const initial = root.getAttribute('data-theme');
      const style = getComputedStyle(button);
      const light = style.backgroundColor;
      try {
        root.dataset.theme = 'dark';
        const dark = style.backgroundColor;
        root.dataset.theme = 'light';
        return { light, dark, restored: style.backgroundColor };
      } finally {
        if (initial === null) root.removeAttribute('data-theme');
        else root.setAttribute('data-theme', initial);
      }
    });
  expect(changes.dark).not.toBe(changes.light);
  expect(changes.restored).toBe(changes.light);
  await page.getByRole('button', { name: 'Use dark theme' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await mkdir('.local/diagnostics/screenshots', { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: '.local/diagnostics/screenshots/m07-library.png', fullPage: true });
  await article.getByRole('button', { name: 'Remove file' }).click();
  await article.getByRole('button', { name: 'Confirm removal' }).click();
  await expect(article).toHaveCount(0);
  await expect(page.getByText('File removed.')).toBeVisible();
  expect(keyCollision).toBe(false);
});

test('a verified student previews private static images without exposing them to AI', async ({
  page,
  request,
}) => {
  await verifiedLearner(page, request);
  await page.getByRole('link', { name: 'Digital library', exact: true }).click();
  await page
    .getByLabel('Add files to your library')
    .setInputFiles(imageSamples.map(({ name, mimeType, buffer }) => ({ name, mimeType, buffer })));
  await expect(page.getByRole('article')).toHaveCount(3, { timeout: 15000 });
  await page.setViewportSize({ width: 390, height: 844 });
  for (const sample of imageSamples) {
    const card = page.getByRole('article').filter({ hasText: sample.name });
    await card.getByRole('button', { name: 'Preview', exact: true }).click();
    const image = card.getByRole('img', { name: 'Preview of ' + sample.name });
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(3);
    await expect(card.getByText('Study selected lines with AI')).toHaveCount(0);
  }
  await page.getByLabel('File type').selectOption('jpeg');
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Lesson.jpg' })).toBeVisible();
  const getFile = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await getFile;
  expect(await readFile(await download.path())).toEqual(imageSamples[1].buffer);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Remove file' }).click();
  await page.getByRole('button', { name: 'Confirm removal' }).click();
  await expect(page.getByText('File removed.')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
});

test('a student resumes a private TXT upload after interruption and reload', async ({
  page,
  request,
}) => {
  await verifiedLearner(page, request);
  await page.getByRole('link', { name: 'Digital library', exact: true }).click();
  const input = {
    name: 'Lectures.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Private synthetic study note.\n'.repeat(2500)),
  };
  const offsets: number[] = [];
  await page.route('**/files/*/parts', async (route) => {
    offsets.push(route.request().postDataJSON().offset);
    if (offsets.length === 2) {
      await expect(
        page.getByRole('progressbar', { name: 'Confirmed upload progress' }),
      ).toHaveAttribute('value', '32768');
      return route.abort('failed');
    }
    return route.continue();
  });
  await page.getByLabel('Add files to your library').setInputFiles(input);
  await expect(page.getByRole('alert')).toContainText('Transfer interrupted');
  await page.reload();
  const row = page.getByRole('article').filter({ hasText: input.name });
  await expect(row).toContainText('32 KiB of');
  await expect(row.getByRole('button', { name: 'Download' })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  const resume = row.getByLabel('Resume with original file');
  await resume.setInputFiles({ ...input, buffer: Buffer.alloc(input.buffer.length, 65) });
  await expect(page.getByRole('alert')).toContainText('Select the original file');
  await resume.setInputFiles(input);
  await expect(row).toContainText('available');
  expect(offsets).toEqual([0, 32768, 32768, 32768, 65536]);
  const saved = page.waitForEvent('download');
  await row.getByRole('button', { name: 'Download', exact: true }).click();
  expect((await readFile(await (await saved).path())).equals(input.buffer)).toBe(true);
  await row.getByRole('button', { name: 'Remove file' }).click();
  await row.getByRole('button', { name: 'Confirm removal' }).click();
  await expect(row).toHaveCount(0);
});

test('an interrupted PNG resumes after reload and stays private until inspection', async ({
  page,
  request,
}) => {
  await verifiedLearner(page, request);
  await page.getByRole('link', { name: 'Digital library', exact: true }).click();
  const { name, buffer, mimeType } = largePng;
  const offsets: number[] = [];
  await page.route('**/files/*/parts', async (route) => {
    offsets.push(route.request().postDataJSON().offset);
    if (offsets.length === 3) return route.abort('failed');
    return route.continue();
  });
  await page.getByLabel('Add files to your library').setInputFiles({ name, buffer, mimeType });
  await expect(page.getByRole('alert')).toContainText('Transfer interrupted');
  await page.reload();
  const row = page.getByRole('article').filter({ hasText: name });
  await expect(row).toContainText('64 KiB of');
  await expect(row.getByRole('button', { name: 'Preview' })).toHaveCount(0);
  await row.getByLabel('Resume with original file').setInputFiles({ name, buffer, mimeType });
  await row.getByRole('button', { name: 'Preview', exact: true }).click();
  expect(offsets).toEqual([0, 32768, 65536, 65536]);
  const preview = row.getByRole('img', { name: 'Preview of ' + name });
  await expect
    .poll(() => preview.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]))
    .toEqual([192, 144]);
  await expect(row.getByText('Study selected lines with AI')).toHaveCount(0);
  const downloaded = page.waitForEvent('download');
  await row.getByRole('button', { name: 'Download', exact: true }).click();
  expect((await readFile(await (await downloaded).path())).equals(buffer)).toBe(true);
  await row.getByRole('button', { name: 'Remove file' }).click();
  await row.getByRole('button', { name: 'Confirm removal' }).click();
  await expect(row).toHaveCount(0);
});

test('document previews preserve source locations across reload and escape all extracted text', async ({
  page,
  request,
}) => {
  await verifiedLearner(page, request);
  await page.getByRole('link', { name: 'Digital library', exact: true }).click();
  const input = page.getByLabel('Add files to your library');
  await input.setInputFiles(
    documentSamples.map(({ name, mimeType, buffer }) => ({ name, mimeType, buffer })),
  );
  await expect(page.getByText('Upload complete.')).toBeVisible({ timeout: 15000 });
  await page.reload();
  await page.setViewportSize({ width: 390, height: 844 });
  for (const doc of documentSamples) {
    const row = page.getByRole('article').filter({ hasText: doc.name });
    await row.getByRole('button', { name: 'Preview', exact: true }).click();
    const preview = row.getByRole('region', { name: 'Extracted document text' });
    await expect(preview.getByRole('listitem')).toHaveCount(doc.units.length);
    await expect(preview.getByRole('listitem').last()).toContainText(doc.anchor);
    await expect(preview.getByRole('listitem').last()).toContainText(doc.units.at(-1)!.text);
    await expect(preview.locator('b')).toHaveCount(0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole('button', { name: 'Use dark theme' }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const sample = documentSamples[3]!;
  const row = page.getByRole('article').filter({ hasText: sample.name });
  const saved = page.waitForEvent('download');
  await row.getByRole('button', { name: 'Download', exact: true }).click();
  expect((await readFile(await (await saved).path())).equals(sample.buffer)).toBe(true);
  await row.getByRole('button', { name: 'Remove file' }).click();
  await row.getByRole('button', { name: 'Confirm removal' }).click();
  await expect(row).toHaveCount(0);
});

test('PDF study shares only the selected passage with consent and cites the source page', async ({
  page,
  request,
}) => {
  await verifiedLearner(page, request);
  await connectStudyFixture(page);
  await page.getByRole('link', { name: 'Digital library', exact: true }).click();
  const { name, mimeType, buffer } = documentSamples[0]!;
  await page.getByLabel('Add files to your library').setInputFiles({ name, mimeType, buffer });
  const row = page.getByRole('article').filter({ hasText: name });
  await row.getByRole('button', { name: 'Preview', exact: true }).click();
  await row.getByText('Study selected lines with AI').click();
  const submit = row.getByRole('button', { name: 'Request document assistance' });
  await expect(submit).toBeDisabled();
  const consent = row.getByRole('checkbox', { name: /I agree to send/ });
  await consent.check();
  await row.getByLabel('First line').fill('2');
  await expect(consent).not.toBeChecked();
  await expect(row.getByText(/Selected from Page 2/)).toBeVisible();
  await expect(row.getByRole('region', { name: 'Selected passage for AI' })).not.toContainText(
    'Private page',
  );
  await consent.check();
  await submit.click();
  await expect(row.getByRole('region', { name: 'Document study results' })).toContainText(
    'Notes.pdf · Page 2 · Line 2',
  );
  await expect(consent).not.toBeChecked();
});

test('audio clips resume privately, expose native controls and stay out of AI study', async ({
  page,
  request,
}) => {
  await verifiedLearner(page, request);
  await page.getByRole('link', { name: 'Digital library', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  let interrupted = false;
  const offsets: number[] = [];
  await page.route('**/files/*/parts', async (route) => {
    const offset: number = route.request().postDataJSON().offset;
    offsets.push(offset);
    if (!interrupted && offset === 32768) {
      interrupted = true;
      return route.abort('failed');
    }
    return route.continue();
  });
  for (const { name, mimeType, buffer, seconds } of audioSamples) {
    const input = { name, mimeType, buffer };
    await page.getByLabel('Add files to your library').setInputFiles(input);
    const row = page.getByRole('article').filter({ hasText: name });
    if (mimeType === 'audio/wav') {
      await expect(page.getByRole('alert')).toContainText('Transfer interrupted');
      await page.reload();
      await expect(row).toContainText('32 KiB of');
      await expect(row.getByRole('button', { name: 'Preview', exact: true })).toHaveCount(0);
      await row.getByLabel('Resume with original file').setInputFiles(input);
    }
    await row.getByRole('button', { name: 'Preview', exact: true }).click();
    const player = row.getByLabel('Preview of ' + name);
    await expect(player).toBeVisible();
    await expect
      .poll(() => player.evaluate((a: HTMLAudioElement) => a.duration))
      .toBeCloseTo(seconds, 1);
    expect(
      await player.evaluate((a: HTMLAudioElement) => a.controls && a.paused && !a.autoplay),
    ).toBe(true);
    await expect(row.getByText('Study selected lines with AI')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const saved = page.waitForEvent('download');
    await row.getByRole('button', { name: 'Download', exact: true }).click();
    expect((await readFile(await (await saved).path())).equals(buffer)).toBe(true);
    await row.getByRole('button', { name: 'Remove file' }).click();
    await row.getByRole('button', { name: 'Confirm removal' }).click();
    await expect(player).toHaveCount(0);
    await expect(row).toHaveCount(0);
  }
  expect(offsets).toEqual([0, 32768, 32768, 0, 32768]);
});

test('private M4A and video clips resume, play through verified byte ranges and release previews', async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  await verifiedLearner(page, request);
  await page.goto('/library');
  await page.setViewportSize({ width: 390, height: 844 });
  let interrupted = false;
  await page.route('**/files/*/parts', async (route) => {
    if (!interrupted && route.request().postDataJSON().offset === 32768) {
      interrupted = true;
      return route.abort('failed');
    }
    await route.continue();
  });
  const ranges: string[] = [];
  page.on('response', (response) => {
    if (response.url().endsWith('/media') && response.status() === 206)
      ranges.push(response.headers()['content-range']!);
  });
  for (const { name, mimeType, buffer } of mediaSamples) {
    const input = { name, mimeType, buffer };
    await page.getByLabel('Add files to your library').setInputFiles(input);
    const row = page.getByRole('article').filter({ hasText: name });
    if (mimeType === 'video/webm') {
      await expect(page.getByRole('alert')).toContainText('Transfer interrupted');
      await page.reload();
      await expect(row).toContainText('32 KiB of');
      await row.getByLabel('Resume with original file').setInputFiles(input);
    }
    const start = ranges.length;
    await row.getByRole('button', { name: 'Preview', exact: true }).click({ timeout: 20000 });
    const player = row.getByLabel('Preview of ' + name);
    await expect(player).toBeVisible();
    await expect.poll(() => player.evaluate((m: HTMLMediaElement) => m.duration)).toBeCloseTo(2, 0);
    expect(ranges.slice(start)).toEqual(
      buffer.length > 262144
        ? [
            'bytes 0-262143/' + buffer.length,
            'bytes 262144-' + (buffer.length - 1) + '/' + buffer.length,
          ]
        : ['bytes 0-' + (buffer.length - 1) + '/' + buffer.length],
    );
    const src = await player.evaluate(async (m: HTMLMediaElement) => {
      if (!m.controls || m.autoplay || !m.paused) throw Error('Unexpected playback controls');
      m.muted = true;
      await m.play();
      m.currentTime = 1;
      m.pause();
      return m.src;
    });
    expect(src.startsWith('blob:')).toBe(true);
    await expect
      .poll(() => player.evaluate((m: HTMLMediaElement) => m.currentTime))
      .toBeGreaterThanOrEqual(0.95);
    await expect(row.getByText('Study selected lines with AI')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const saved = page.waitForEvent('download');
    await row.getByRole('button', { name: 'Download', exact: true }).click();
    expect((await readFile(await (await saved).path())).equals(buffer)).toBe(true);
    await row.getByRole('button', { name: 'Close preview' }).click();
    await expect(player).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(
          async (url) =>
            fetch(url).then(
              () => false,
              () => true,
            ),
          src,
        ),
      )
      .toBe(true);
    await row.getByRole('button', { name: 'Remove file' }).click();
    await row.getByRole('button', { name: 'Confirm removal' }).click();
    await expect(row).toHaveCount(0);
  }
});

test('scanned PDF recognition requires local consent and a second decision for sharing', async ({
  page,
  request,
}) => {
  await verifiedLearner(page, request);
  await connectStudyFixture(page);
  await page.goto('/library');
  await page.setViewportSize({ width: 390, height: 844 });
  let calls = 0;
  page.on('request', (r) => {
    if (r.url().endsWith('/recognize')) calls++;
  });
  await page.getByLabel('Add files to your library').setInputFiles(scannedPage);
  const row = page.getByRole('article').filter({ hasText: scannedPage.name });
  const disclosure = row.getByText('Read scanned pages', { exact: true });
  await disclosure.focus();
  await disclosure.press('Enter');
  const read = row.getByRole('button', { name: 'Read with OCR' });
  await expect(read).toBeDisabled();
  expect(calls).toBe(0);
  await page.keyboard.press('Tab');
  await expect(row.getByLabel(/I agree to run OCR/)).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(read).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(row.getByRole('list', { name: 'Source lines' })).toContainText(
    'Queue stores data in order',
  );
  expect(calls).toBe(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await mkdir('.local/diagnostics/screenshots', { recursive: true });
  await row.screenshot({ path: '.local/diagnostics/screenshots/m07-recognized.png' });
  await row.getByText('Study selected lines with AI').click();
  const send = row.getByRole('button', { name: 'Request document assistance' });
  await row.getByLabel(/I agree to send/).check();
  await expect(send).toBeDisabled();
  await row.getByLabel(/I reviewed the draft/).check();
  await send.click();
  await expect(row.getByRole('region', { name: 'Document study results' })).toContainText(
    'Scanned.pdf · Page 1 · Line 1',
  );
  await expect(row.getByLabel(/I reviewed the draft/)).not.toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await row.getByRole('button', { name: 'Close preview' }).click();
  await row.getByText('Read scanned pages', { exact: true }).click();
  await expect(read).toBeDisabled();
  await expect(row.getByText('Study selected lines with AI')).toHaveCount(0);
});

test('speech recognition is opt-in and silence leaves no study text', async ({ page, request }) => {
  await verifiedLearner(page, request);
  await page.goto('/library');
  const { name, mimeType, buffer } = audioSamples[0];
  await page.getByLabel('Add files to your library').setInputFiles({ name, mimeType, buffer });
  const row = page.getByRole('article').filter({ hasText: name });
  await row.getByText('Transcribe speech', { exact: true }).click();
  const create = row.getByRole('button', { name: 'Create draft transcript' });
  await expect(create).toBeDisabled();
  const agree = row.getByLabel(/I agree to transcribe/);
  await agree.check();
  await create.click();
  await expect(page.getByRole('alert')).toContainText('No usable speech');
  await expect(agree).not.toBeChecked();
  await expect(row.getByText('Study selected lines with AI')).toHaveCount(0);
});

// The opt-in native run also exercises a real synthesized voice. No speech
// model, voice, or private audio is required by the deterministic CI suite.
if (process.env.LIBRARY_REAL_SCAN === '1') {
  test('real local speech creates temporary time anchors without a provider', async ({
    page,
    request,
  }) => {
    await verifiedLearner(page, request);
    await page.goto('/library');
    const buffer = execFileSync('/usr/bin/python3', [
      '-B',
      'workers/files/test_recognition.py',
      '--spoken-numbers',
    ]);
    const name = 'Spoken numbers.wav';
    await page
      .getByLabel('Add files to your library')
      .setInputFiles({ name, mimeType: 'audio/wav', buffer });
    const row = page.getByRole('article').filter({ hasText: name });
    await row.getByText('Transcribe speech', { exact: true }).click();
    await row.getByLabel(/I agree to transcribe/).check();
    await row.getByRole('button', { name: 'Create draft transcript' }).click();
    await expect(row.getByText('Draft transcript', { exact: true })).toBeVisible({
      timeout: 10000,
    });
    await expect(row.getByRole('list', { name: 'Source lines' })).toContainText(
      /00:00[.]\d{3}–00:0[0-2][.]\d{3}/,
    );
    await page.reload();
    await expect(row.getByText('Transcribe speech', { exact: true })).toBeVisible();
    await expect(row.getByRole('list', { name: 'Source lines' })).toHaveCount(0);
  });
}
