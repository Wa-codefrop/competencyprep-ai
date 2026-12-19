import { expect, test, type Page, type APIRequestContext } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { authEmulatorUrl } from '../fixtures/emulators.js';
async function prepare(page: Page, request: APIRequestContext, label: string) {
  const email = `mentor-browser-${Date.now()}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Your name').fill(label);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!2026');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: `Welcome, ${label}.` })).toBeVisible();
  await page.getByRole('link', { name: 'AI connections', exact: true }).click();
  const codes = (
    await (
      await request.get(`${authEmulatorUrl}/emulator/v1/projects/demo-competencyprep/oobCodes`)
    ).json()
  ).oobCodes as { email: string; oobCode: string }[];
  const code = codes.find((c) => c.email === email)!;
  await page.goto(`/auth/action?mode=verifyEmail&oobCode=${encodeURIComponent(code.oobCode)}`);
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('link', { name: 'AI connections', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'AI provider', exact: true })
    .selectOption('qa-provider');
  await page.getByLabel('Model name', { exact: true }).fill('synthetic/mentor-model');
  await page.getByLabel('API key', { exact: true }).fill('synthetic-browser-provider-credential');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Save connection', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('has been saved');
  await page.getByRole('link', { name: 'Learning memory', exact: true }).click();
  await page.getByRole('button', { name: 'Create memory map', exact: true }).click();
  await expect(page.locator('.react-flow')).toBeVisible();
  await page.getByRole('link', { name: 'AI mentor', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Topic', exact: true })
    .selectOption({ label: 'Introduction to problem solving' });
  await page
    .getByRole('checkbox', {
      name: 'I consent to sending this lesson context to my saved provider.',
    })
    .check();
  await page.getByRole('button', { name: 'Create lesson', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start explanation', exact: true })).toBeEnabled();
}
test('mentor teaches all five stages, safely renders content, withholds keys and submits formative checkpoint without mastery', async ({
  page,
  request,
}) => {
  await prepare(page, request, 'Mentor Learner');
  const savedUrl = page.url();
  await page.getByRole('button', { name: 'Start explanation', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Synthetic stage 1', exact: true })).toBeVisible();
  expect(await page.evaluate(() => 'mentorUnsafe' in window)).toBe(false);
  await expect(page.locator('.mentor-content img')).toHaveCount(0);
  await expect(page.locator('.mentor-content a')).toHaveCount(0);
  await expect(page.locator('.mentor-content table')).toBeVisible();
  await expect(page.locator('.mentor-content math')).toBeVisible();
  await expect(page.getByRole('img', { name: /Generated concept diagram/ })).toBeVisible();
  await page.getByRole('button', { name: 'Explain more simply', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Synthetic stage 1', exact: true })).toHaveCount(
    2,
  );
  await page
    .getByRole('combobox', { name: 'Follow-up language', exact: true })
    .selectOption('Urdu');
  await page.getByRole('button', { name: 'Explain in Urdu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Synthetic stage 1', exact: true })).toHaveCount(
    3,
  );
  for (const stage of ['Technical breakdown', 'Examination radar', 'Interview angle']) {
    await page.getByRole('button', { name: `Continue to ${stage}`, exact: true }).click();
    await expect(page.getByRole('listitem').filter({ hasText: stage }).first()).toHaveAttribute(
      'aria-current',
      'step',
    );
  }
  const checkpoint = page.waitForResponse(
    (r) => r.url().endsWith('/generate') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Continue to Checkpoint', exact: true }).click();
  const before = JSON.stringify(await (await checkpoint).json());
  expect(before).not.toContain('PRIVATE_KEY_');
  expect(before).not.toContain('PRIVATE_ANSWER_SUMMARY');
  await expect(page.getByRole('heading', { name: 'Try it yourself', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Try it yourself', exact: true })).toBeVisible();
  const groups = await page.locator('.mentor-question').all();
  for (const [index, group] of groups.entries())
    await group
      .getByRole('radio', { name: index === 0 ? 'Last arrival' : 'First arrival', exact: true })
      .check();
  await page
    .getByRole('textbox', { name: 'Describe a queue example and its boundary case.', exact: true })
    .fill('First arrival is served first; the empty queue is a boundary case.');
  await page.getByRole('button', { name: 'Submit checkpoint', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: '2 of 3 scenario answers correct', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Add missed questions to notebook', exact: true }).click();
  await expect(page.getByText(/Missed objective questions are available/)).toBeVisible();
  await page.getByRole('link', { name: 'Open mistake notebook', exact: true }).click();
  await expect(
    page.getByRole('article').filter({
      has: page.getByRole('link', { name: 'Review original mentor lesson', exact: true }),
    }),
  ).toHaveCount(1);
  await page.getByRole('link', { name: 'Review original mentor lesson', exact: true }).click();
  await page.getByRole('button', { name: 'Feedback on my practical answer', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Synthetic stage 6', exact: true })).toBeVisible();
  expect(await page.evaluate(() => 'mentorUnsafe' in window)).toBe(false);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await mkdir('.local/qa', { recursive: true });
  await page.screenshot({ path: '.local/qa/m04-mentor-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({ path: '.local/qa/m04-mentor-mobile.png', fullPage: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: '.local/qa/m04-mentor-mobile-viewport.png' });
  await page.goto(savedUrl);
  await expect(
    page.getByRole('heading', { name: '2 of 3 scenario answers correct', exact: true }),
  ).toBeVisible();
});
test('mentor keeps saved lessons during provider outage, records reports and clears conversation on consent withdrawal/deletion', async ({
  page,
  request,
}) => {
  await prepare(page, request, 'Private Mentor Learner');
  await page.getByRole('button', { name: 'Start explanation', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Synthetic stage 1', exact: true })).toBeVisible();
  await page
    .getByRole('textbox', { name: 'What should the mentor focus on? (optional)', exact: true })
    .fill('simulate-provider-outage');
  await page.getByRole('button', { name: 'Another example', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Saved explanations remain below');
  await expect(page.getByRole('heading', { name: 'Synthetic stage 1', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reload saved lesson', exact: true }).click();
  await page.getByRole('button', { name: 'Report this explanation', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Describe the issue', exact: true })
    .fill('This generated example needs a correction.');
  await page.getByRole('button', { name: 'Save report', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Your report was saved privately.' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Use dark theme', exact: true }).click();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await mkdir('.local/qa', { recursive: true });
  await page.screenshot({ path: '.local/qa/m04-mentor-dark.png', fullPage: true });
  await page.getByText('Review or withdraw consent', { exact: true }).click();
  await page
    .getByRole('checkbox', {
      name: 'I consent to sending this lesson context to my saved provider.',
    })
    .uncheck();
  await page
    .getByRole('button', { name: 'Save consent and clear conversation', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Synthetic stage 1', exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByRole('button', { name: 'Start explanation', exact: true })).toBeDisabled();
  await page
    .getByRole('checkbox', { name: 'I want to delete this saved lesson.', exact: true })
    .check();
  const oldUrl = page.url();
  await page.getByRole('button', { name: 'Delete lesson', exact: true }).click();
  await expect(page).toHaveURL(/\/mentor$/);
  await page.goto(oldUrl);
  await expect(page.getByRole('alert')).toContainText('Lesson not found');
});
