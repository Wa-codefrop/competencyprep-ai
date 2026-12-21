import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { authEmulatorUrl } from '../fixtures/emulators.js';
import { mkdir } from 'node:fs/promises';

test('a student saves an interview draft and obtains opted-in feedback from their selected provider', async ({
  page,
  request,
}) => {
  const email = `placement-browser-${randomUUID()}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Interview Learner');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!2026');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Interview Learner.' })).toBeVisible();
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
  await page.getByRole('link', { name: 'AI connections', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'AI provider', exact: true })
    .selectOption('qa-provider');
  await page
    .getByRole('textbox', { name: 'Model name', exact: true })
    .fill('synthetic/placement-model');
  await page.getByLabel('API key', { exact: true }).fill('synthetic-browser-provider-credential');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Save connection', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('has been saved');
  await page.getByRole('link', { name: 'Placement preparation', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Target job role', exact: true })
    .selectOption('Data Analyst');
  await page.getByRole('combobox', { name: 'Preferred stack', exact: true }).selectOption('Data');
  await page
    .getByRole('combobox', { name: 'Programming language', exact: true })
    .selectOption('SQL');
  await page
    .getByRole('combobox', { name: 'Interview difficulty', exact: true })
    .selectOption('Intermediate');
  await page.getByRole('combobox', { name: 'Interview type', exact: true }).selectOption('SQL');
  await page.getByRole('button', { name: 'Start mock interview', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Data Analyst mock interview', exact: true }),
  ).toBeVisible();
  const first = page.getByRole('textbox', { name: 'Answer to question 1', exact: true });
  const second = page.getByRole('textbox', { name: 'Answer to question 2', exact: true });
  await first.fill('Count issued orders at one row per customer.');
  await page.getByRole('button', { name: 'Save interview draft', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Draft saved.');
  await page.reload();
  await expect(first).toHaveValue('Count issued orders at one row per customer.');
  await second.fill('Use a left join and preserve customers with no orders.');
  await page.getByRole('button', { name: 'Submit interview', exact: true }).click();
  const feedback = page.getByRole('button', { name: 'Get AI interview feedback', exact: true });
  await expect(feedback).toBeDisabled();
  await page.getByRole('checkbox', { name: /I consent to send these responses/ }).check();
  await feedback.click();
  await expect(
    page.getByText('AI coaching · qa-provider / synthetic/placement-model'),
  ).toBeVisible();
  await expect(page.getByText('Confidence cues', { exact: true })).toBeVisible();
  await expect(page.getByText('Practise the zero-order case.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Practise the zero-order case.', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Use dark theme', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await mkdir('.local/diagnostics/screenshots', { recursive: true });
  await page.screenshot({
    path: '.local/diagnostics/screenshots/m06-placement-mobile-dark.png',
    fullPage: true,
  });
  await page.getByRole('link', { name: 'All interviews', exact: true }).click();
  await expect(page.getByText(/Feedback available/)).toBeVisible();
});
