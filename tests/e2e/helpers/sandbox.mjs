import { test as base, expect } from 'playwright/test';
import { weddingFiles } from './synthetic-images.mjs';

export { expect };
export const test = base.extend({
  page: async ({ context, page, baseURL }, use) => {
    let blocked = 0;
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      // Replace the home screen demo even before the file picker opens.
      if (url.origin === baseURL && url.pathname.startsWith('/samples/')) {
        return route.fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="tan"/></svg>',
        });
      }
      if (url.origin === baseURL || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
      blocked++;
      return route.abort();
    });
    await context.routeWebSocket('**/*', socket => {
      blocked++;
      return socket.close();
    });
    await page.addInitScript(() => {
      window.printCalls = 0;
      window.print = () => window.printCalls++;
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'books' && window.saveFault) {
          window.droppedWrites++;
          if (window.saveFault === 'abort') this.transaction.abort();
          return;
        }
        return put.apply(this, args);
      };
      window.droppedWrites = 0;
    });
    await page.goto('/');
    await use(page);
    expect(blocked, 'Unexpected network requests').toBe(0);
  },
});

export const button = (page, name) => page.getByRole('button', { name, exact: true });
export const saved = page => expect(page.locator('header [role=status]')).toHaveText('Saved');

export async function importWedding(page) {
  const files = await weddingFiles(page);
  const picker = page.waitForEvent('filechooser');
  await button(page, 'Choose photos').click();
  const chooser = await picker;
  const started = Date.now();
  await chooser.setFiles(files);
  await expect(page.locator('figcaption')).toContainText('20 photos');
  return started;
}
