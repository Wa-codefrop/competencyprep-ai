import { randomUUID } from 'node:crypto';
import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { seedAssessmentBrowser } from '../fixtures/assessment-browser.js';
import { authEmulatorUrl } from '../fixtures/emulators.js';
async function register(page: Page, request: APIRequestContext) {
  const email = `assessment-browser-${randomUUID()}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Mistake Learner');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!2026');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Mistake Learner.' })).toBeVisible();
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
test('submitted misses import without duplicates, preserve original grades and support isolated saved retries and correction notes', async ({
  page,
  request,
}) => {
  const f = await register(page, request);
  await page.goto('/assessments');
  await page
    .getByRole('combobox', { name: 'Question bank', exact: true })
    .selectOption(`${f.bank.id}/v1`);
  await page.getByLabel('Question count (practice / NSCT)').fill('3');
  await page.getByLabel('Minutes (custom / historical)').fill('3');
  await page.getByRole('button', { name: 'Start timed paper', exact: true }).click();
  let answeredObjective = false;
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText(new RegExp(`^Question ${i + 1} of 3`))).toBeVisible();
    const written = page.getByRole('textbox', { name: 'Written response', exact: true });
    if (await written.count()) {
      await written.fill('A queue preserves arrival order.');
      await expect(page.getByText('Saved on server', { exact: true })).toBeVisible();
    } else if (!answeredObjective) {
      await page.getByRole('radio', { name: 'Stack', exact: true }).check();
      answeredObjective = true;
      await expect(page.getByText('Saved on server', { exact: true })).toBeVisible();
    }
    if (i < 2) await page.getByRole('button', { name: 'Next question', exact: true }).click();
  }
  const submittedResponse = page.waitForResponse(
    (r) => r.url().endsWith('/submit') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Submit assessment', exact: true }).click();
  const original = (await (await submittedResponse).json()).data;
  await expect(page.getByRole('heading', { name: 'Objective results', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add missed questions to notebook', exact: true }).click();
  await expect(page.getByText(/Missed objective questions are available/)).toBeVisible();
  const imported = page.waitForResponse(
    (r) => r.url().endsWith('/mistake-imports') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Add missed questions to notebook', exact: true }).click();
  expect((await (await imported).json()).data).toMatchObject({ imported: 0, existing: 2 });
  await page.getByRole('link', { name: 'Open mistake notebook', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Assessment mistake notebook', exact: true }),
  ).toBeVisible();
  const entries = page.getByRole('article');
  await expect(entries).toHaveCount(2);
  await expect(page.getByText(/Original result: incorrect/)).toHaveCount(1);
  await expect(page.getByText(/Original result: unanswered/)).toHaveCount(1);
  await entries
    .first()
    .getByRole('textbox', { name: 'My correction note', exact: true })
    .fill('Remember FIFO; do not confuse it with a stack.');
  await entries
    .first()
    .getByRole('checkbox', { name: 'Bookmark this recorded mistake', exact: true })
    .check();
  await entries.first().getByRole('button', { name: 'Save correction note', exact: true }).click();
  await expect(
    entries.first().getByText('Your correction note was saved.', { exact: true }),
  ).toBeVisible();
  const activeResponse = page.waitForResponse(
    (r) => /\/mistake-practice\/[a-f0-9-]{36}$/.test(r.url()) && r.request().method() === 'GET',
  );
  await entries
    .first()
    .getByRole('button', { name: 'Practice this question', exact: true })
    .click();
  const activeBody = (await (await activeResponse).json()).data;
  expect(activeBody.result).toBeNull();
  expect(JSON.stringify(activeBody)).not.toContain('correctOptionIds');
  expect(JSON.stringify(activeBody)).not.toContain('PRIVATE_BROWSER_EXPLANATION');
  await page.reload();
  const practice = page.locator('#mistake-retry');
  await expect(
    practice.getByRole('heading', { name: 'Question retry', exact: true }),
  ).toBeVisible();
  await entries
    .first()
    .getByRole('textbox', { name: 'My correction note', exact: true })
    .fill('Unsaved correction draft during recall.');
  await practice.getByRole('radio', { name: 'Queue', exact: true }).check();
  await practice.getByRole('button', { name: 'Submit practice answer', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(practice.getByText('Retry submitted · correct', { exact: true })).toBeVisible();
  await expect(practice.getByText(/PRIVATE_BROWSER_EXPLANATION/)).toBeVisible();
  await expect(entries.first().getByText(/1 completed retries · 1 correct/)).toBeVisible();
  await expect(
    entries.first().getByRole('textbox', { name: 'My correction note', exact: true }),
  ).toHaveValue('Unsaved correction draft during recall.');
  await entries.first().getByRole('button', { name: 'Save correction note', exact: true }).click();
  await expect(entries.first().getByRole('alert')).toContainText('entry changed');
  await expect(
    entries.first().getByRole('textbox', { name: 'My correction note', exact: true }),
  ).toHaveValue('Unsaved correction draft during recall.');
  await entries
    .first()
    .getByRole('button', { name: 'Reload saved correction', exact: true })
    .click();
  await page.reload();
  await expect(
    entries.first().getByRole('textbox', { name: 'My correction note', exact: true }),
  ).toHaveValue('Remember FIFO; do not confuse it with a stack.');
  await page
    .getByRole('searchbox', { name: 'Search recorded mistakes', exact: true })
    .fill('Remember FIFO');
  await expect(entries).toHaveCount(1);
  const originalResponse = page.waitForResponse(
    (r) =>
      r.url().endsWith(`/assessment-attempts/${original.id}`) && r.request().method() === 'GET',
  );
  await entries
    .first()
    .getByRole('link', { name: 'Review original assessment', exact: true })
    .click();
  expect((await (await originalResponse).json()).data.result).toEqual(original.result);
  await page.getByRole('link', { name: 'Open mistake notebook', exact: true }).click();
  await page.getByRole('button', { name: 'Use dark theme', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await mkdir('.local/diagnostics/screenshots', { recursive: true });
  await page.screenshot({
    path: '.local/diagnostics/screenshots/m06-mistakes-mobile-dark.png',
    fullPage: true,
  });
  await page
    .getByRole('button', { name: 'Focus rapid-fire on this topic', exact: true })
    .first()
    .click();
  await page
    .getByRole('combobox', { name: 'Rapid-fire question bank', exact: true })
    .selectOption(`${f.bank.id}/v1`);
  await page.getByRole('spinbutton', { name: 'Rapid-fire question count', exact: true }).fill('1');
  const issued = page.waitForResponse(
    (r) => r.url().endsWith('/assessment-attempts') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Start rapid-fire', exact: true }).click();
  const rapid = (await (await issued).json()).data;
  expect(rapid).toMatchObject({
    mode: 'rapid-fire',
    durationSeconds: 60,
    practiceOnly: true,
    masteryEligible: false,
  });
  expect(rapid.questions).toHaveLength(1);
  expect(rapid.questions[0].options.length).toBeGreaterThan(1);
  expect(rapid.questions[0]).not.toHaveProperty('correctOptionIds');
  await expect(page.getByRole('heading', { name: /^Rapid-fire ·/ })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await register(page, request);
  await page.goto('/revision?section=mistakes');
  await expect(
    page.getByText('No recorded mistakes match these filters.', { exact: true }),
  ).toBeVisible();
});
