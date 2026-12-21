import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile, mkdir } from 'node:fs/promises';
async function register(page: Page) {
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Revision Learner');
  await page.getByLabel('Email address').fill(`revision-browser-${randomUUID()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!2026');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Revision Learner.' })).toBeVisible();
  await page.getByRole('link', { name: 'Revision center', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Revision center', exact: true })).toBeVisible();
}
test('private study notes and mistake entries persist, filter, export, edit and delete without crossing accounts', async ({
  page,
}) => {
  await register(page);
  await page.getByRole('button', { name: 'Study materials', exact: true }).click();
  await page.getByRole('combobox', { name: 'Material type', exact: true }).selectOption('note');
  const title = `Private queue note ${randomUUID()}`;
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page
    .getByLabel('Note / correction', { exact: true })
    .fill('A queue preserves arrival order.\n  handle_empty_queue()');
  await page.getByLabel('Subject', { exact: true }).fill('Data structures');
  await page.getByLabel('Folder', { exact: true }).fill('Recall notes');
  await page.getByLabel('Bookmark this material', { exact: true }).check();
  await page.getByRole('button', { name: 'Save study material', exact: true }).click();
  const article = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  await expect(article).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Study materials', exact: true }).click();
  await page.getByRole('combobox', { name: 'Filter type', exact: true }).selectOption('note');
  await page.getByLabel('Filter subject', { exact: true }).fill('Data structures');
  await page.getByLabel('Filter folder', { exact: true }).fill('Recall notes');
  await page.getByLabel('Bookmarked only', { exact: true }).check();
  await page.getByLabel('Search materials', { exact: true }).fill('empty_queue');
  await expect(article).toBeVisible();
  expect(
    await article.getByText('A queue preserves arrival order.', { exact: false }).innerText(),
  ).toContain('\n  handle_empty_queue()');
  const download = page.waitForEvent('download');
  await article.getByRole('button', { name: 'Export text', exact: true }).click();
  const saved = await (await download).path(),
    text = await readFile(saved!, 'utf8');
  expect(text).toContain('Student-authored note');
  expect(text).toContain('  handle_empty_queue()');
  await article.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill(title + ' edited');
  await page.getByRole('button', { name: 'Save study material', exact: true }).click();
  const edited = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: title + ' edited', exact: true }) });
  await expect(edited).toBeVisible();
  await edited.getByRole('button', { name: 'Delete', exact: true }).click();
  await edited.getByRole('button', { name: 'Confirm delete', exact: true }).click();
  await expect(edited).toHaveCount(0);
  for (const label of ['Search materials', 'Filter subject', 'Filter folder'])
    await page.getByLabel(label, { exact: true }).fill('');
  await page.getByRole('combobox', { name: 'Filter type', exact: true }).selectOption('');
  await page.getByLabel('Bookmarked only', { exact: true }).uncheck();
  await page.getByRole('combobox', { name: 'Material type', exact: true }).selectOption('mistake');
  await page.getByLabel('Title', { exact: true }).fill('Synthetic misconception correction');
  await page
    .getByLabel('Note / correction', { exact: true })
    .fill('I confused queue and stack order; a queue removes the oldest item.');
  await page.getByRole('button', { name: 'Save study material', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Synthetic misconception correction', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await register(page);
  await page.getByRole('button', { name: 'Study materials', exact: true }).click();
  await expect(page.getByText('No materials match these filters.', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Synthetic misconception correction', exact: true }),
  ).toHaveCount(0);
});
test('daily recall and consented deduplicated reminders work with keyboard, mobile, dark theme and axe', async ({
  page,
}) => {
  await register(page);
  await page.getByRole('button', { name: 'Study materials', exact: true }).click();
  await page
    .getByLabel('Question / front', { exact: true })
    .fill('Which structure preserves arrival order?');
  await page
    .getByLabel('Answer / back', { exact: true })
    .fill('A queue uses first-in, first-out order.');
  await page.getByRole('button', { name: 'Save study material', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Which structure preserves arrival order?', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Reminders', exact: true }).click();
  const revisionStatus = page.getByRole('status').filter({ hasText: 'Current timezone:' });
  await expect(revisionStatus).toContainText('Reminders disabled');
  await page.getByLabel('Revision timezone', { exact: true }).fill('Asia/Karachi');
  await page.getByLabel('Enable in-app revision reminders', { exact: true }).check();
  await page.getByRole('button', { name: 'Save revision preferences', exact: true }).click();
  await expect(revisionStatus).toContainText('Reminders enabled');
  await page.getByRole('button', { name: 'Check due reminders', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mark read', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Check due reminders', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Check due reminders', exact: true }),
  ).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Mark read', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Mark read', exact: true }).click();
  await expect(page.getByText('Read', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Daily queue', exact: true }).click();
  await expect(page.getByText('1 flashcard due', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show answer', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByText('A queue uses first-in, first-out order.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Good', exact: true }).click();
  await expect(page.getByText('0 flashcards due', { exact: true })).toBeVisible();
  await expect(page.getByText(/· good · Next due/)).toBeVisible();
  await page.reload();
  await expect(page.getByText('0 flashcards due', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Use dark theme', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Study materials', exact: true }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Reminders', exact: true }).click();
  await expect(
    page.getByRole('checkbox', { name: 'Enable in-app revision reminders', exact: true }),
  ).toBeChecked();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await mkdir('.local/diagnostics/screenshots', { recursive: true });
  await page.screenshot({
    path: '.local/diagnostics/screenshots/m06-revision-reminders-mobile-dark.png',
    fullPage: true,
  });
});

test('study schedules require opt-in, survive reload and remove associated notices', async ({
  page,
}) => {
  await register(page);
  await page.getByRole('button', { name: 'Reminders', exact: true }).click();
  await page.getByLabel('Assessment schedules', { exact: true }).check();
  await page.getByRole('button', { name: 'Save study reminders' }).click();
  await expect(page.getByText('1 of 7 categories enabled')).toBeVisible();
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await page.getByLabel('Event name').fill('Programming assessment');
  await page.getByLabel('Event date').fill(date);
  await page.getByRole('button', { name: 'Schedule event' }).click();
  await expect(page.getByRole('button', { name: 'Remove event' })).toBeVisible();
  await page.reload();
  const check = page.getByRole('button', { name: 'Check study reminders' });
  await check.click();
  const notice = page.getByRole('article', { name: 'Study reminder' });
  await expect(notice).toHaveCount(1);
  await expect(notice).toContainText('Programming assessment');
  await check.click();
  await expect(check).toBeEnabled();
  await expect(notice).toHaveCount(1);
  await notice.getByRole('button', { name: 'Mark study reminder read' }).click();
  await expect(notice.getByText('Read', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Use dark theme' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Remove event' }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByText('No study reminders yet.')).toBeVisible();
});
