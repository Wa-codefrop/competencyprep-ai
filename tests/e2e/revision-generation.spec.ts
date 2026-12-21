import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { authEmulatorUrl } from '../fixtures/emulators.js';

test('generated cards and summaries require consent and owner review, persist AI origin, and render safely on mobile', async ({
  page,
  request,
}) => {
  const email = `generation-browser-${randomUUID()}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Generation Learner');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!2026');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Generation Learner.' })).toBeVisible();
  await page.getByRole('link', { name: 'AI connections', exact: true }).click();
  const codes = (
    await (
      await request.get(`${authEmulatorUrl}/emulator/v1/projects/demo-competencyprep/oobCodes`)
    ).json()
  ).oobCodes as { email: string; oobCode: string }[];
  await page.goto(
    `/auth/action?mode=verifyEmail&oobCode=${encodeURIComponent(codes.find((c) => c.email === email)!.oobCode)}`,
  );
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('link', { name: 'Revision center', exact: true }).click();
  await page.getByRole('button', { name: 'Study materials', exact: true }).click();
  await page.getByRole('combobox', { name: 'Material type', exact: true }).selectOption('note');
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Queue source');
  await page
    .getByRole('textbox', { name: 'Note / correction', exact: true })
    .fill('A queue is FIFO.\n  queue.pop()\n<img src=x onerror="window.generationUnsafe=true">');
  await page.getByRole('button', { name: 'Save study material', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Queue source', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Generate materials', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Saved source', exact: true })
    .selectOption({ label: 'Queue source' });
  await expect(page.getByRole('button', { name: 'Generate drafts', exact: true })).toBeDisabled();
  await page.getByRole('checkbox', { name: /I consent to send this material/ }).check();
  await page.getByRole('button', { name: 'Generate drafts', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Save an AI connection');
  await page.getByRole('link', { name: 'Manage AI connection', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'AI provider', exact: true })
    .selectOption('qa-provider');
  await page
    .getByRole('textbox', { name: 'Model name', exact: true })
    .fill('synthetic/revision-model');
  await page.getByLabel('API key', { exact: true }).fill('synthetic-browser-provider-credential');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Save connection', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('has been saved');
  await page.goto('/revision?section=generate');
  await page
    .getByRole('combobox', { name: 'Saved source', exact: true })
    .selectOption({ label: 'Queue source' });
  await page.getByRole('checkbox', { name: /I consent to send this material/ }).check();
  await page.getByRole('button', { name: 'Generate drafts', exact: true }).click();
  const cards = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Flashcard drafts from Queue source', exact: true }),
  });
  await expect(cards).toBeVisible();
  await expect(cards.getByRole('checkbox')).toHaveCount(3);
  await page.reload();
  await expect(cards).toBeVisible();
  await expect(
    cards.getByRole('button', { name: 'Save selected drafts', exact: true }),
  ).toBeDisabled();
  await cards.getByRole('checkbox', { name: 'Save draft 1', exact: true }).check();
  await cards.getByRole('checkbox', { name: 'Save draft 3', exact: true }).check();
  await cards.getByRole('button', { name: 'Save selected drafts', exact: true }).click();
  await expect(cards.getByRole('status')).toHaveText('Reviewed and saved · 2 materials');
  await expect(cards.getByRole('checkbox')).toHaveCount(0);
  await page
    .getByRole('combobox', { name: 'Saved source', exact: true })
    .selectOption({ label: 'Queue source' });
  await page.getByRole('combobox', { name: 'Generate', exact: true }).selectOption('summary');
  await page.getByRole('checkbox', { name: /I consent to send this material/ }).check();
  await page.getByRole('button', { name: 'Generate drafts', exact: true }).click();
  const summary = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Summary draft from Queue source', exact: true }),
  });
  await expect(summary).toBeVisible();
  await expect(summary.getByRole('checkbox')).toHaveCount(1);
  await summary.getByRole('checkbox', { name: 'Save draft 1', exact: true }).check();
  await summary.getByRole('button', { name: 'Save selected drafts', exact: true }).click();
  await expect(summary.getByRole('status')).toContainText('1 materials');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Use dark theme', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => 'generationUnsafe' in window)).toBe(false);
  await mkdir('.local/diagnostics/screenshots', { recursive: true });
  await page.screenshot({
    path: '.local/diagnostics/screenshots/m06-generated-mobile-dark.png',
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Study materials', exact: true }).click();
  await page.getByRole('combobox', { name: 'Filter type', exact: true }).selectOption('flashcard');
  await expect(page.locator('.revision-material')).toHaveCount(2);
  const saved = page
    .locator('.revision-material')
    .filter({ has: page.getByRole('heading', { name: 'Synthetic recall 1', exact: true }) });
  await expect(saved).toContainText('AI-assisted flashcard');
  await expect(saved).toContainText('synthetic/revision-model');
  const downloading = page.waitForEvent('download');
  await saved.getByRole('button', { name: 'Export text', exact: true }).click();
  const download = await downloading;
  const { readFile } = await import('node:fs/promises');
  expect(await readFile((await download.path())!, 'utf8')).toContain('AI-assisted flashcard');
});
