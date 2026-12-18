// Uses the built app as a person would. Only the system's file dialogs are replaced.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { ResultReader } from '@filetwin/core';
import { _electron, type ElectronApplication, expect, type Page, test } from '@playwright/test';
import { phoneFile, reportBytes, temporaryFolder } from './helpers';
import { jpeg, tiff } from './media';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const disk = temporaryFolder();
const data = temporaryFolder();
const screenshots = process.env.SCREENSHOTS;
let app: ElectronApplication;
let page: Page;

async function launch() {
  app = await _electron.launch({ args: [root, `--user-data-dir=${data.path('profile')}`] });
  page = await app.firstWindow();
  page.on('pageerror', (error) => {
    throw error;
  });
}
const picture = async (name: string) => {
  if (screenshots) await page.screenshot({ path: `${screenshots}/${name}.png` });
};
/** Makes the next file dialog return this path. */
const choose = (path: string) =>
  app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] });
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false });
  }, path);

const FILES = 100_000;

test.beforeAll(async () => {
  disk.write('Photos/Holiday/beach copy.jpg', 'beach');
  disk.write('Photos/Holiday/beach second copy.jpg', 'beach');
  for (let i = 0; i < 40; i++) disk.write(`Photos/IMG_${i}.jpg`, `photo ${i}`);
  // A smaller copy of a phone photo, as a messaging app would make it.
  disk.write(
    'Photos/Shared/IMG-20260502-WA0007.jpg',
    jpeg(tiff('2026:05:02 10:11:12', '345'), 1600, 1200),
  );
  const original = jpeg(tiff('2026:05:02 10:11:12', '345'), 4000, 3000).toString('latin1');
  data.write(
    'phone.filetwin.gz',
    reportBytes([
      phoneFile('DCIM/Camera/beach.jpg', 'beach', { capturedAt: '2026-05-01T09:00:00' }),
      ...Array.from({ length: FILES }, (_, i) =>
        phoneFile(`DCIM/Camera/IMG_${String(i).padStart(4, '0')}.jpg`, `photo ${i}`),
      ),
      phoneFile('DCIM/Camera/hidden.jpg', 'x', { hash: undefined, unread: 'original-unavailable' }),
      phoneFile('DCIM/Camera/20260502_101112.jpg', original, {
        capturedAt: '2026-05-02T10:11:12.345',
        width: 4000,
        height: 3000,
      }),
    ]),
  );
  data.write('broken.filetwin.gz', reportBytes([phoneFile('a', 'a')]).subarray(0, 60));
  await launch();
});

test.afterAll(async () => {
  await app.close();
  disk.clean();
  data.clean();
});

test('the page is isolated from the computer', async () => {
  expect(
    await page.evaluate(() => [
      typeof process,
      typeof require,
      Object.keys(window.filetwin).length,
    ]),
  ).toEqual(['undefined', 'undefined', 13]);
  // BR-PRIV-01
  const answer = await page.evaluate(() =>
    fetch('https://example.com').then(
      () => 'connected',
      () => 'blocked',
    ),
  );
  expect(answer).toBe('blocked');
  const refused = await page.evaluate(() =>
    window.filetwin.getRows({ group: 'x' } as never).then(
      () => 'accepted',
      () => 'refused',
    ),
  );
  expect(refused).toBe('refused');
});

test('explains a damaged report', async () => {
  await picture('1-empty');
  await choose(data.path('broken.filetwin.gz'));
  await page.getByRole('button', { name: 'Open report' }).click();
  await expect(page.getByRole('alert')).toContainText('damaged');
});

test('opens a report, adds a folder and compares', async () => {
  await choose(data.path('phone.filetwin.gz'));
  await page.getByRole('button', { name: 'Open report' }).click();
  await expect(page.getByText('Test phone')).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();

  await choose(disk.path('Photos'));
  await page.getByRole('button', { name: 'Add folder or drive' }).click();
  await expect(page.getByText(disk.path('Photos'))).toBeVisible();

  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  // Comparing 100,000 phone files with a folder takes several seconds.
  await expect(page.getByRole('tab', { name: 'Identical' })).toContainText('41', {
    timeout: 60_000,
  });
  await expect(page.getByRole('tab', { name: 'Not found' })).toContainText('99,960');
  await expect(page.getByRole('tab', { name: 'Not checked' })).toContainText('1');
  await picture('2-not-found');
});

test('shows every copy of a file', async () => {
  await page.getByRole('tab', { name: 'Identical' }).click();
  await expect(page.getByRole('button', { name: /beach\.jpg.*and 1 more/ })).toBeVisible();
  await page.getByRole('button', { name: /beach\.jpg/ }).click();
  const details = page.getByRole('region', { name: 'File details' });
  await expect(details.getByText('beach second copy.jpg')).toBeVisible();

  await app.evaluate(({ shell }) => {
    shell.showItemInFolder = (path) => {
      (globalThis as { shown?: string }).shown = path;
    };
  });
  await details.getByRole('button', { name: 'Show in Explorer' }).first().click();
  await expect
    .poll(() => app.evaluate(() => (globalThis as { shown?: string }).shown))
    .toBe(disk.path('Photos\\Holiday\\beach copy.jpg'));
  await picture('3-details');
});

test('explains what could not be checked', async () => {
  await page.getByRole('tab', { name: 'Not checked' }).click();
  await expect(page.getByText(/Allow photo locations and scan again/)).toBeVisible();
});

test('BR-MATCH-08: shows a probable version side by side, and remembers the answer', async () => {
  await page.getByRole('tab', { name: 'Probably the same' }).click();
  await expect(page.getByRole('tab', { name: 'Probably the same' })).toContainText('1');
  await page.getByRole('button', { name: /20260502_101112\.jpg/ }).click();
  const details = page.getByRole('region', { name: 'File details' });
  await expect(details.getByText('Same capture time, Same proportions')).toBeVisible();
  await expect(
    details.getByRole('row', { name: /Size in pixels.*4000 × 3000.*1600 × 1200/ }),
  ).toBeVisible();
  await expect(details.getByText(/not identical copies/)).toBeVisible();
  await picture('5-probable');

  await details.getByRole('button', { name: 'Same', exact: true }).click();
  await expect(details.getByText('You said it is the same photo or video.')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Identical' })).toContainText('41');
  await details.getByRole('button', { name: 'Undo' }).click();
  await details.getByRole('button', { name: 'Not the same' }).click();
  await expect(page.getByRole('tab', { name: 'Not found' })).toContainText('99,961');
});

test('scrolls through thousands of files and searches them', async () => {
  await page.getByRole('tab', { name: 'Not found' }).click();
  await expect(page.getByRole('button', { name: /IMG_0040/ })).toBeVisible();
  await page.locator('.list').evaluate((list) => {
    list.scrollTop = list.scrollHeight;
  });
  await expect(page.getByRole('button', { name: /IMG_99999/ })).toBeVisible();
  expect(await page.locator('.list li').count()).toBeLessThan(60);

  await page.getByRole('searchbox').fill('img_9999.');
  await expect(page.locator('.list li')).toHaveCount(1);
  await page.getByRole('searchbox').fill('nothing like this');
  await expect(page.getByText('No file matches your search.')).toBeVisible();
  await page.getByRole('searchbox').fill('');
});

test('saves the results', async () => {
  const path = data.path('results.csv');
  await choose(path);
  await page.getByRole('button', { name: 'Save as table' }).click();
  await expect(page.getByRole('status')).toContainText(path);
  expect(readFileSync(path, 'utf8').split('\r\n')).toHaveLength(FILES + 5);
});

test('saves the results for the phone', async () => {
  const path = data.path('results.filetwin.gz');
  await choose(path);
  await page.getByRole('button', { name: 'Save for phone' }).click();
  await expect(page.getByRole('status')).toContainText('open it in FileTwin there');
  let records = 0;
  const reader = new ResultReader(() => records++);
  reader.push(gunzipSync(readFileSync(path)).toString('utf8'));
  expect(reader.finish().phone.deviceName).toBe('Test phone');
  expect(records).toBe(FILES + 3);
});

test('BR-SAFE-02: never says that a file is safe to delete', async () => {
  expect(await page.locator('body').innerText()).not.toMatch(/safe to|can (now )?(be )?delete/i);
});

test('is usable in a small window', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(860, 560));
  await page.getByRole('tab', { name: 'Identical' }).click();
  await expect(page.getByRole('button', { name: /beach\.jpg/ })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  await picture('4-small');
});

test('remembers everything after a restart', async () => {
  await app.close();
  await launch();
  await expect(page.getByText('Test phone')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Identical' })).toContainText('41');
});
