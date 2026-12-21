import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { seedMemoryBrowserEvidence } from '../fixtures/memory-browser.js';
import { readFile, mkdir } from 'node:fs/promises';
async function register(page: Page, label: string) {
  await page.goto('/register');
  await page.getByLabel('Your name').fill(label);
  const email = `memory-browser-${Date.now()}@example.test`;
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!2026');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: `Welcome, ${label}.` })).toBeVisible();
  return email;
}
test('memory graph and accessible list preserve source topics, optional edits, exports and owner isolation without awarding mastery', async ({
  page,
}) => {
  await register(page, 'Memory Student');
  await page.getByRole('link', { name: 'Learning memory', exact: true }).click();
  await page.getByLabel('Map title', { exact: true }).fill('My computing memory <script>');
  await page.getByRole('button', { name: 'Create memory map', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'My computing memory <script>', exact: true }),
  ).toBeVisible();
  const url = page.url();
  await expect(page.locator('.react-flow')).toBeVisible();
  await page.getByRole('button', { name: 'Expand Programming Fundamentals', exact: true }).click();
  await page
    .getByRole('button', { name: 'Open topic: Introduction to problem solving', exact: true })
    .click();
  const details = page.getByRole('region', { name: 'Topic memory details' });
  await expect(details.getByText(/Mastery: Insufficient evidence/)).toBeVisible();
  await details.getByRole('combobox', { name: 'My confidence', exact: true }).selectOption('5');
  await details
    .getByRole('textbox', { name: 'My learning notes', exact: true })
    .fill('Private note <img src=x onerror="window.bad=1">');
  await details
    .getByRole('textbox', { name: 'Personal subtopics (one per line)', exact: true })
    .fill('My worked example');
  await details
    .getByRole('checkbox', { name: 'I am currently studying this topic', exact: true })
    .check();
  await details.getByRole('button', { name: 'Add self-reported session', exact: true }).click();
  await details.getByRole('button', { name: 'Save personal memory', exact: true }).click();
  await expect(
    page.getByText('Your personal memory has been saved.', { exact: true }),
  ).toBeVisible();
  await expect(details.getByText(/Mastery: Insufficient evidence/)).toBeVisible();
  await expect(details.getByText('30 minutes', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => 'bad' in window)).toBe(false);
  await page.reload();
  await expect(page.locator('.react-flow')).toBeVisible();
  await page
    .getByLabel('Search memory topics', { exact: true })
    .fill('Introduction to problem solving');
  await page
    .getByRole('button', { name: 'Open topic: Introduction to problem solving', exact: true })
    .click();
  await expect(
    details.getByRole('textbox', { name: 'My learning notes', exact: true }),
  ).toHaveValue('Private note <img src=x onerror="window.bad=1">');
  await expect(details.getByRole('combobox', { name: 'My confidence', exact: true })).toHaveValue(
    '5',
  );
  await expect(details.getByText(/Mastery: Insufficient evidence/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Open subtopic: My worked example', exact: true }),
  ).toBeVisible();
  const jsonDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export memory JSON', exact: true }).click();
  const json = await readFile((await (await jsonDownload).path())!, 'utf8');
  const exported = JSON.parse(json) as { nodes: { kind: string }[] };
  expect(exported.nodes.filter((n) => n.kind === 'topic').length).toBeGreaterThan(300);
  expect(json).not.toContain('Private note');
  const svgDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export memory SVG', exact: true }).click();
  const svg = await readFile((await (await svgDownload).path())!, 'utf8');
  expect(svg).toContain('&lt;script&gt;');
  expect(svg).not.toContain('<script>');
  expect(svg).toContain('<path');
  await page.getByText('Edit the personal map title', { exact: true }).click();
  await page.getByLabel('Personal map title', { exact: true }).fill('My renamed computing memory');
  await page.getByRole('button', { name: 'Save map title', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'My renamed computing memory', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close details', exact: true }).click();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await mkdir('.local/qa', { recursive: true });
  await page.locator('.memory-graph').screenshot({ path: '.local/qa/m03-memory-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Zoom in on memory map', exact: true }).click();
  await page.getByRole('button', { name: 'Fit memory map', exact: true }).click();
  await page.locator('.memory-graph').scrollIntoViewIfNeeded();
  const viewport = page.locator('.react-flow__viewport'),
    beforePan = await viewport.getAttribute('style');
  const graphBounds = (await page.locator('.memory-graph').boundingBox())!;
  await page.mouse.move(graphBounds.x + graphBounds.width - 10, graphBounds.y + 15);
  await page.mouse.down();
  await page.mouse.move(graphBounds.x + graphBounds.width - 70, graphBounds.y + 80, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => viewport.getAttribute('style')).not.toBe(beforePan);
  await page.getByRole('button', { name: 'Fit memory map', exact: true }).click();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.locator('.memory-graph').screenshot({ path: '.local/qa/m03-memory-mobile.png' });
  await page.getByRole('combobox', { name: 'Memory view', exact: true }).selectOption('list');
  await page
    .getByRole('button', { name: 'Open topic: Introduction to problem solving', exact: true })
    .focus();
  await page.keyboard.press('Enter');
  await details
    .getByRole('button', { name: 'Delete optional personal memory', exact: true })
    .click();
  await expect(
    page.getByText('Optional personal memory deleted; assessed evidence is retained.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    details.getByRole('textbox', { name: 'My learning notes', exact: true }),
  ).toHaveValue('');
  await expect(details.getByRole('combobox', { name: 'My confidence', exact: true })).toHaveValue(
    '',
  );
  await page.getByRole('button', { name: 'Close details', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Filter knowledge state', exact: true })
    .selectOption('weak');
  await expect(
    page.getByText('No matching topics. Change your filters.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Learning memory snapshot' })).toContainText(
    'My renamed computing memory',
  );
  await expect(page.getByRole('region', { name: 'Learning memory snapshot' })).toContainText(
    '0 topics with demonstrated mastery',
  );
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await register(page, 'Other Memory Student');
  await page.goto(url);
  await expect(page.getByRole('alert')).toContainText('Could not load this memory map');
});

test('synthetic trusted evidence drives all six graph states; optional deletion retains grades and retention stays an estimate', async ({
  page,
}) => {
  const email = await register(page, 'Evidence Memory Student');
  await page.getByRole('link', { name: 'Learning memory', exact: true }).click();
  await page.getByLabel('Map title', { exact: true }).fill('Synthetic evidence memory');
  await page.getByRole('button', { name: 'Create memory map', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Synthetic evidence memory', exact: true }),
  ).toBeVisible();
  const mapId = new URL(page.url()).pathname.split('/').at(-1)!;
  const topics = await seedMemoryBrowserEvidence(email!, mapId);
  await page.getByRole('button', { name: 'Refresh evidence', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Filter memory subject', exact: true })
    .selectOption('programming-fundamentals');
  const states = ['not-started', 'learning', 'needs-practice', 'mastered', 'weak', 'revision-due'];
  for (const [i, state] of states.entries()) {
    await page
      .getByRole('combobox', { name: 'Filter knowledge state', exact: true })
      .selectOption(state);
    await expect(
      page.getByRole('button', { name: `Open topic: ${topics[i]!.name}`, exact: true }),
    ).toContainText(
      state === 'learning'
        ? 'Currently learning'
        : state === 'mastered'
          ? 'Mastered'
          : state === 'weak'
            ? 'Weak area'
            : state === 'revision-due'
              ? 'Revision due'
              : state === 'needs-practice'
                ? 'Needs practice'
                : 'Not started',
    );
  }
  await page.getByRole('button', { name: `Open topic: ${topics[5]!.name}`, exact: true }).click();
  const details = page.getByRole('region', { name: 'Topic memory details' });
  await expect(details.getByText(/Mastery: 100%/)).toBeVisible();
  await expect(details.getByText(/estimate, not measured knowledge/)).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Filter knowledge state', exact: true })
    .selectOption('mastered');
  await page.getByRole('button', { name: `Open topic: ${topics[3]!.name}`, exact: true }).click();
  await expect(details.getByText(/Synthetic saved practice advice/)).toBeVisible();
  await details.getByRole('button', { name: 'Browse all scored evidence', exact: true }).click();
  await expect(
    details.getByRole('list', { name: 'Scored evidence archive' }).getByRole('listitem'),
  ).toHaveCount(3);
  await details
    .getByRole('button', { name: 'Delete optional personal memory', exact: true })
    .click();
  await expect(
    page.getByText('Optional personal memory deleted; assessed evidence is retained.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(details.getByText(/Mastery: 100%/)).toBeVisible();
  await expect(details.getByText(/Synthetic saved practice advice/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Use dark theme', exact: true }).click();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page
    .locator('.memory-graph')
    .screenshot({ path: '.local/qa/m03-memory-evidence-detail-dark.png' });
  await page.getByRole('button', { name: 'Close details', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Filter knowledge state', exact: true })
    .selectOption('all');
  await page.getByRole('button', { name: 'Expand Programming Fundamentals', exact: true }).click();
  await page.getByRole('button', { name: 'Fit memory map', exact: true }).click();
  await page
    .locator('.memory-graph')
    .screenshot({ path: '.local/qa/m03-memory-evidence-dark.png' });
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Learning memory snapshot' })).toContainText(
    '2 topics with demonstrated mastery',
  );
  await page.getByRole('link', { name: 'Continue from learning memory', exact: true }).click();
  await expect(
    page
      .getByRole('region', { name: 'Topic memory details' })
      .getByRole('heading', { name: topics[4]!.name, exact: true }),
  ).toBeVisible();
});

test('personal analytics shows saved study time, civil dates and an accessible activity table', async ({
  page,
}) => {
  await register(page, 'Analytics Learner');
  await page.getByRole('link', { name: 'Learning memory', exact: true }).click();
  await page.getByLabel('Map title', { exact: true }).fill('Analytics study map');
  await page.getByRole('button', { name: 'Create memory map', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Analytics study map', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Expand Programming Fundamentals', exact: true }).click();
  await page
    .getByRole('button', { name: 'Open topic: Introduction to problem solving', exact: true })
    .click();
  const details = page.getByRole('region', { name: 'Topic memory details' });
  await details.getByRole('spinbutton', { name: 'Study minutes', exact: true }).fill('25');
  await details.getByRole('button', { name: 'Add self-reported session', exact: true }).click();
  await details.getByRole('button', { name: 'Save personal memory', exact: true }).click();
  await expect(
    page.getByText('Your personal memory has been saved.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Personal analytics', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Personal analytics', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Recorded on Analytics study map', { exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Reporting period', exact: true }).selectOption('7');
  await page.getByText('Daily activity table', { exact: true }).click();
  const table = page.getByRole('table', { name: 'Activity by date', exact: true });
  await expect(table.getByRole('row')).toHaveCount(8);
  await expect(table.getByRole('cell', { name: '25', exact: true })).toHaveCount(1);
  await expect(
    page.getByText('More matched objective practice needed', { exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Use dark theme', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await mkdir('.local/diagnostics/screenshots', { recursive: true });
  await page.screenshot({
    path: '.local/diagnostics/screenshots/m06-analytics-mobile-dark.png',
    fullPage: true,
  });
});
