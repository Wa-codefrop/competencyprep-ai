import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { seedAssessmentBrowser } from '../fixtures/assessment-browser.js';
import { authEmulatorUrl } from '../fixtures/emulators.js';
async function prepare(page: Page, request: APIRequestContext) {
  const email = `assessment-browser-${randomUUID()}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Assessment Learner');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!2026');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Assessment Learner.' })).toBeVisible();
  const codes = (
      await (
        await request.get(`${authEmulatorUrl}/emulator/v1/projects/demo-competencyprep/oobCodes`)
      ).json()
    ).oobCodes as { email: string; oobCode: string }[],
    code = codes.find((c) => c.email === email)!;
  await page.goto(`/auth/action?mode=verifyEmail&oobCode=${encodeURIComponent(code.oobCode)}`);
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  return seedAssessmentBrowser(email);
}
async function connection(page: Page) {
  await page.goto('/settings/ai');
  await page
    .getByRole('combobox', { name: 'AI provider', exact: true })
    .selectOption('qa-provider');
  await page.getByLabel('Model name', { exact: true }).fill('synthetic/m05-model');
  await page.getByLabel('API key', { exact: true }).fill('synthetic-browser-provider-credential');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Save connection', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('has been saved');
}
test('timed paper autosaves, flags, navigates, survives reload, protects keys, reviews and reports on mobile/dark/keyboard', async ({
  page,
  request,
}) => {
  const f = await prepare(page, request);
  await page.goto('/assessments');
  await page
    .getByRole('combobox', { name: 'Question bank', exact: true })
    .selectOption(`${f.bank.id}/v1`);
  await page.getByLabel('Question count (practice / NSCT)').fill('3');
  await page.getByLabel('Minutes (custom / historical)').fill('1');
  const issuance = page.waitForResponse(
    (r) => r.url().endsWith('/assessment-attempts') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Start timed paper', exact: true }).click();
  expect(JSON.stringify(await (await issuance).json())).not.toContain(
    'PRIVATE_BROWSER_EXPLANATION',
  );
  await expect(page.getByRole('timer')).toBeVisible();
  const url = page.url();
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText(new RegExp(`^Question ${i + 1} of 3`))).toBeVisible();
    const text = page.getByRole('textbox', { name: 'Written response', exact: true });
    if (await text.count())
      await text.fill(
        'A queue preserves arrival order; an empty queue is a boundary case.\n  if empty: handle_boundary()',
      );
    else await page.getByRole('radio', { name: 'Queue', exact: true }).check();
    if (i === 0) await page.getByRole('checkbox', { name: 'Flag for review', exact: true }).check();
    await expect(page.getByText('Saved on server', { exact: true })).toBeVisible();
    if (i < 2) await page.getByRole('button', { name: 'Next question', exact: true }).click();
  }
  await page.reload();
  await expect(page.getByText('Flagged: 1', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Submit assessment', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Objective results', exact: true })).toBeVisible();
  await expect(page.getByText(/100% · 2 correct/)).toBeVisible();
  await expect(page.getByText(/PRIVATE_BROWSER_EXPLANATION/).first()).toBeVisible();
  expect(
    await page
      .getByText('Your response: A queue preserves arrival order;', { exact: false })
      .first()
      .innerText(),
  ).toContain('\n  if empty: handle_boundary()');
  expect(
    await page.locator('h3').filter({ hasText: 'print(type(q).__name__)' }).innerText(),
  ).toContain('\n    pass');
  await page.getByText('Report this question', { exact: true }).first().click();
  await page
    .getByLabel('Describe the problem', { exact: true })
    .first()
    .fill('Synthetic browser content report describing an unclear option.');
  await page.getByRole('button', { name: 'Send question report', exact: true }).first().click();
  await expect(
    page.getByText('Report received for publisher review.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Use dark theme', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await mkdir('.local/diagnostics/screenshots', { recursive: true });
  await page.screenshot({
    path: '.local/diagnostics/screenshots/m05-paper-mobile-dark.png',
    fullPage: true,
  });
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Objective results', exact: true })).toBeVisible();
});
test('approved checkpoint submits practical work and trusted synthetic evaluation updates memory without premature mastery', async ({
  page,
  request,
}) => {
  const f = await prepare(page, request);
  await connection(page);
  await page.goto('/assessments');
  await page
    .getByRole('combobox', { name: 'Approved checkpoint', exact: true })
    .selectOption(`${f.checkpoint.id}/v1`);
  await page
    .getByRole('combobox', { name: 'Learning memory map', exact: true })
    .selectOption(f.mapId);
  await page.getByRole('button', { name: 'Start checkpoint', exact: true }).click();
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText(new RegExp(`^Question ${i + 1} of 3`))).toBeVisible();
    if (await page.getByRole('textbox', { name: 'Written response', exact: true }).count())
      await page
        .getByRole('textbox', { name: 'Written response', exact: true })
        .fill('A queue preserves arrival order, and an empty queue is a boundary case.');
    else await page.getByRole('radio', { name: 'Queue', exact: true }).check();
    await expect(page.getByText('Saved on server', { exact: true })).toBeVisible();
    if (i < 2) await page.getByRole('button', { name: 'Next question', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Submit assessment', exact: true }).click();
  await page.getByRole('checkbox', { name: /I consent to sending this submitted work/ }).check();
  await page.getByRole('button', { name: 'Evaluate submitted work', exact: true }).click();
  await expect(page.getByText('ai-assisted · passed', { exact: true })).toBeVisible();
  await page.getByText(/^Rubric feedback for /).click();
  await expect(
    page.getByText('Synthetic browser rubric protocol evidence.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      /Insufficient evidence: objective, practical and scored revision|Mastery policy awaits curriculum administrator approval/,
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Review evidence and learning unlocks', exact: true }),
  ).toHaveAttribute('href', `/memory-maps/${f.mapId}`);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
test('prompt phase preserves exact autosaved text and denies AI features until submission, then records two evaluations', async ({
  page,
  request,
}) => {
  const f = await prepare(page, request);
  await connection(page);
  await page.goto('/assessments');
  await page
    .getByRole('combobox', { name: 'Reviewed prompt task', exact: true })
    .selectOption(`${f.task.id}/v1`);
  await page.getByRole('button', { name: 'Begin prompt writing', exact: true }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  const url = page.url(),
    text =
      'Request architecture models, quantitative thresholds, evidence of failure, inclusive safety testing and justified tools with limits.';
  await page.getByRole('textbox', { name: 'Your prompt', exact: true }).fill(text);
  await expect(page.getByText('Saved on server', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Your prompt', exact: true })).toHaveValue(text);
  await page.goto('/mentor');
  await expect(
    page.getByText(/AI access is unavailable during your prompt-writing phase/).first(),
  ).toBeVisible();
  await page.goto(url);
  await page.getByRole('button', { name: 'Submit prompt', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Submitted prompt', exact: true })).toBeVisible();
  await page.getByRole('checkbox', { name: /I consent to sending this submitted work/ }).check();
  await page.getByRole('button', { name: 'Evaluate submitted work', exact: true }).click();
  await expect(page.getByText('100/100 · Distinguished', { exact: true })).toBeVisible();
  await expect(page.getByText('GA1 (Part B only): Attained', { exact: true })).toBeVisible();
  await page.getByText(/^Evaluation 1 evidence/).click();
  await expect(
    page
      .getByText('Synthetic browser evidence; no real-model quality claim.', { exact: false })
      .first(),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.reload();
  await expect(page.getByText('100/100 · Distinguished', { exact: true })).toBeVisible();
  await page.getByText(/^Evaluation 1 evidence/).click();
  await page.getByRole('button', { name: 'Save feedback to revision', exact: true }).click();
  await page.getByRole('link', { name: 'Open study materials', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Prompt writing feedback', exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Assessment feedback note.*ai-assisted/)).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'View original feedback', exact: true }),
  ).toHaveAttribute('href', new URL(url).pathname);
});
