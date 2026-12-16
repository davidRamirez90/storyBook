import { test, expect, button, importWedding } from './helpers/sandbox.mjs';

test('aborted book transaction warns the editor', async ({ page }) => {
  await importWedding(page);
  await page.evaluate(() => { window.saveFault = 'abort'; });
  await button(page, 'Make my book').click();
  await expect(page.locator('header [role=status]')).toHaveText('Not saved');
  await expect(page.locator('.fb-warning')).toHaveText('Can’t save on this device. Keep this tab open and print a copy.');
  expect(await page.evaluate(() => window.droppedWrites)).toBe(1);
});
